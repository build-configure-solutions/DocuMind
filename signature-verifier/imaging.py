"""
Forense immagine (Fase 3) — indizi EURISTICI, non prove.

- EXIF: software di fotoritocco (Photoshop/GIMP/…) → warning; data di modifica ≠ scatto → info.
  È il segnale più affidabile.
- ELA (Error Level Analysis) su JPEG: media dell'errore dopo ricompressione → info (suggestivo,
  notoriamente inaffidabile da solo). Soglia euristica, tunabile.

Copy-move / ricampionamento (pesanti, falsi positivi) sono follow-up.
"""
import io

from PIL import Image, ExifTags
import numpy as np
import piexif

try:
    from c2pa import Reader as _C2paReader
except Exception:  # pragma: no cover
    _C2paReader = None

try:
    import cv2
except Exception:  # pragma: no cover
    cv2 = None


def detect_copy_move(data, min_cluster=8, min_dist=40, desc_dist=40):
    """Rileva regioni DUPLICATE (copy-move) via ORB self-match + clustering degli offset.
    Un vero clone produce molti match con la STESSA traslazione → cluster dominante.
    ⚠️ Su documenti con strutture ripetute (tabelle/righe) può dare falsi positivi."""
    if cv2 is None:
        return None
    arr = np.frombuffer(data, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_GRAYSCALE)
    if img is None:
        return None
    h, w = img.shape
    m = max(h, w)
    if m > 1500:  # downscale per velocità
        s = 1500.0 / m
        img = cv2.resize(img, (int(w * s), int(h * s)))
    orb = cv2.ORB_create(nfeatures=2000)
    kp, des = orb.detectAndCompute(img, None)
    if des is None or len(kp) < 10:
        return {"detected": False, "matches": 0, "topCluster": 0}
    bf = cv2.BFMatcher(cv2.NORM_HAMMING)
    knn = bf.knnMatch(des, des, k=3)
    offsets = {}
    pairs = 0
    for ms in knn:
        for mm in ms:
            if mm.queryIdx >= mm.trainIdx:   # salta self + dedup (A-B == B-A)
                continue
            if mm.distance > desc_dist:
                continue
            p1, p2 = kp[mm.queryIdx].pt, kp[mm.trainIdx].pt
            dx, dy = p2[0] - p1[0], p2[1] - p1[1]
            if (dx * dx + dy * dy) ** 0.5 < min_dist:  # troppo vicini → non un clone
                continue
            key = (round(dx / 10) * 10, round(dy / 10) * 10)  # offset binnato
            offsets[key] = offsets.get(key, 0) + 1
            pairs += 1
    top = max(offsets.values()) if offsets else 0
    return {"detected": top >= min_cluster, "matches": pairs, "topCluster": int(top)}

EDITOR_HINTS = ("photoshop", "gimp", "affinity", "paint.net", "pixelmator", "lightroom",
                "snapseed", "canva", "inkscape", "imagemagick")

ELA_MEAN_THRESHOLD = 8.0  # euristico


def _exif(img):
    findings, meta = [], {}
    try:
        exif = img.getexif()
    except Exception:  # noqa: BLE001
        exif = None
    if not exif:
        return findings, meta
    tags = {ExifTags.TAGS.get(k, k): v for k, v in exif.items()}
    software = str(tags.get("Software", "") or "").strip()
    if software:
        meta["software"] = software
        if any(h in software.lower() for h in EDITOR_HINTS):
            findings.append({"code": "image_editor", "severity": "warning",
                             "message": f"Immagine prodotta/modificata con software di fotoritocco: {software}."})
    dt_orig = tags.get("DateTimeOriginal")
    dt_mod = tags.get("DateTime")
    if dt_orig:
        meta["dateTimeOriginal"] = str(dt_orig)
    if dt_mod:
        meta["dateTime"] = str(dt_mod)
    if dt_orig and dt_mod and str(dt_orig) != str(dt_mod):
        findings.append({"code": "exif_modified", "severity": "info",
                         "message": "Data di modifica EXIF diversa dalla data di scatto."})
    return findings, meta


# Tabella di quantizzazione luminanza JPEG standard (ITU-T T.81 Annex K).
STD_LUM = [16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55,
           14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62,
           18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92,
           49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99]


def _jpeg_quant(img, findings):
    """Stima qualità JPEG + tabelle di quantizzazione non standard (indizio di editor/ri-salvataggio).
    Confronto ordine-indipendente (sorted) per evitare ambiguità zig-zag/raster. Ritorna {quality, standard}."""
    q = getattr(img, "quantization", None)
    lum = q.get(0) if q else None
    if not lum or len(lum) < 64:
        return None
    arr = np.sort(np.asarray(lum[:64], dtype=np.float64))
    std = np.sort(np.asarray(STD_LUM, dtype=np.float64))
    scale = float(np.median(arr / std) * 100.0)
    if scale <= 0:
        return None
    quality = (200.0 - scale) / 2.0 if scale < 100 else 5000.0 / scale
    quality = round(max(1.0, min(100.0, quality)), 1)
    predicted = np.clip(np.floor((std * scale + 50.0) / 100.0), 1, 255)
    rel_err = float(np.mean(np.abs(predicted - arr) / np.maximum(arr, 1.0)))
    standard = rel_err <= 0.12
    if not standard:
        findings.append({"code": "nonstandard_quant", "severity": "info",
                         "message": f"Tabelle di quantizzazione JPEG non standard (qualità ~{quality}): "
                                    f"tipiche di software di editing/ri-salvataggio (indizio, non prova)."})
    return {"quality": quality, "standard": standard}


def _ela(img, quality=90):
    rgb = img.convert("RGB")
    buf = io.BytesIO()
    rgb.save(buf, "JPEG", quality=quality)
    recomp = Image.open(io.BytesIO(buf.getvalue())).convert("RGB")
    a = np.asarray(rgb, dtype=np.int16)
    b = np.asarray(recomp, dtype=np.int16)
    diff = np.abs(a - b)
    return float(diff.mean()), float(diff.max())


def _thumbnail_and_camera(data, findings, meta):
    """Mismatch thumbnail EXIF vs immagine + incoerenza fotocamera/editor (segnali solidi)."""
    try:
        ex = piexif.load(data)
    except Exception:  # noqa: BLE001
        return

    def _txt(ifd, tag):
        v = ifd.get(tag)
        if isinstance(v, bytes):
            return v.decode("ascii", "ignore").replace("\x00", "").strip()
        return str(v).strip() if v is not None else ""

    zeroth = ex.get("0th", {})
    make = _txt(zeroth, piexif.ImageIFD.Make)
    model = _txt(zeroth, piexif.ImageIFD.Model)
    if make:
        meta["make"] = make
    if model:
        meta["model"] = model

    software = str(meta.get("software", "")).lower()
    if (make or model) and software and any(h in software for h in EDITOR_HINTS):
        findings.append({"code": "camera_then_editor", "severity": "warning",
                         "message": f"Immagine da fotocamera ({make} {model}) ma salvata con software di "
                                    f"fotoritocco ({meta.get('software')})."})

    thumb = ex.get("thumbnail")
    if thumb:
        try:
            t = np.asarray(Image.open(io.BytesIO(thumb)).convert("L").resize((64, 64)), dtype=np.float32).flatten()
            m = np.asarray(Image.open(io.BytesIO(data)).convert("L").resize((64, 64)), dtype=np.float32).flatten()
            if t.std() > 1 and m.std() > 1:
                corr = float(np.corrcoef(t, m)[0, 1])
                meta["thumbnailCorr"] = round(corr, 3)
                if corr < 0.80:
                    findings.append({"code": "thumbnail_mismatch", "severity": "warning",
                                     "message": f"La miniatura EXIF non corrisponde all'immagine "
                                                f"(correlazione {corr:.2f}): possibile modifica dopo lo scatto."})
        except Exception:  # noqa: BLE001
            pass


def _c2pa(data, fmt):
    """C2PA / Content Credentials: provenienza firmata crittograficamente (forte, quando presente)."""
    if _C2paReader is None:
        return None
    mime = f"image/{(fmt or 'jpeg').lower()}"
    try:
        reader = _C2paReader(mime, io.BytesIO(data))
    except Exception:  # noqa: BLE001  — tipicamente: nessun manifest C2PA
        return {"present": False}
    try:
        valid = None
        try:
            valid = bool(reader.is_valid())
        except Exception:  # noqa: BLE001
            pass
        manifest = {}
        try:
            manifest = reader.get_active_manifest() or {}
        except Exception:  # noqa: BLE001
            pass
        sig = manifest.get("signature_info") or {}
        return {
            "present": True,
            "valid": valid,
            "claimGenerator": manifest.get("claim_generator") or None,
            "issuer": sig.get("issuer") or sig.get("common_name"),
        }
    finally:
        try:
            reader.close()
        except Exception:  # noqa: BLE001
            pass


def analyze_image(data: bytes, copy_move: bool = False):
    try:
        img = Image.open(io.BytesIO(data))
        img.load()
    except Exception as e:  # noqa: BLE001
        return {"type": "image", "status": "ERROR", "error": str(e), "findings": []}

    fmt = img.format
    findings, exif_meta = _exif(img)
    _thumbnail_and_camera(data, findings, exif_meta)
    ela = None
    jpeg_info = None
    if fmt == "JPEG":
        try:
            mean, mx = _ela(img)
            ela = {"mean": round(mean, 2), "max": round(mx, 2)}
            if mean > ELA_MEAN_THRESHOLD:
                findings.append({"code": "ela_high", "severity": "info",
                                 "message": f"Error Level Analysis elevata (media {mean:.1f}) — possibile "
                                            f"ricompressione/manomissione (indizio, non prova)."})
        except Exception:  # noqa: BLE001
            pass
        try:
            jpeg_info = _jpeg_quant(img, findings)
        except Exception:  # noqa: BLE001
            pass

    c2pa_res = _c2pa(data, fmt)
    if c2pa_res and c2pa_res.get("present"):
        if c2pa_res.get("valid") is False:
            findings.append({"code": "c2pa_invalid", "severity": "warning",
                             "message": "Manifest C2PA presente ma NON valido: provenienza compromessa."})
        else:
            gen = c2pa_res.get("claimGenerator")
            findings.append({"code": "c2pa_present", "severity": "info",
                             "message": f"Provenienza C2PA presente{' e valida' if c2pa_res.get('valid') else ''}"
                                        + (f" — {gen}" if gen else "") + "."})

    cm = None
    if copy_move:
        try:
            cm = detect_copy_move(data)
            if cm and cm.get("detected"):
                findings.append({"code": "copy_move", "severity": "warning",
                                 "message": f"Regioni duplicate rilevate (copy-move, cluster {cm['topCluster']}): "
                                            f"possibile clonazione — verificare (può anche essere struttura ripetuta legittima)."})
        except Exception:  # noqa: BLE001
            pass

    has_warn = any(f["severity"] == "warning" for f in findings)
    return {
        "type": "image",
        "format": fmt,
        "status": "WARNING" if has_warn else "CLEAN",
        "riskLevel": "medium" if has_warn else ("low" if findings else "none"),
        "findings": findings,
        "exif": exif_meta or None,
        "ela": ela,
        "jpeg": jpeg_info,
        "c2pa": c2pa_res if (c2pa_res and c2pa_res.get("present")) else None,
        "copyMove": cm,
    }
