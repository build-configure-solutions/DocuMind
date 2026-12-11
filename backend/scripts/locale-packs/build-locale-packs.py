#!/usr/bin/env python3
"""
Sorgente dei pack ro-RO ed es-ES (Romania, Spagna).

Genera backend/src/services/skills/packs/<locale>.json nello stesso formato di
src/services/skills/pack/pack.json (PA Italia), da cui la build ricava categorie e prompt
con SKILL_PACK=<locale> (vedi Dockerfile e documentation/AVVIO_DA_SORGENTI.md).

Le istruzioni ai modelli sono in italiano (come l'interfaccia e il pack PA Italia); i valori
estratti restano nella lingua del documento. Gli id delle aree sono gli stessi del pack
italiano; gli id di categoria universali (fattura, contratto, dgue, …) sono condivisi,
quelli propri di un paese hanno un nome locale.

Uso:  python3 scripts/locale-packs/build-locale-packs.py
"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'services', 'skills', 'packs'))

AREA_TITLES = {
    'contabile_fiscale': 'Area contabile / fiscale',
    'giuridica_contrattuale': 'Area giuridica / contrattuale',
    'requisiti_verifiche': 'Area requisiti e verifiche (appalti pubblici)',
    'tecnica_patrimonio': 'Area tecnica e patrimonio',
    'anagrafica': 'Area anagrafica / dichiarazioni',
    'gdpr': 'Protezione dei dati (GDPR)',
    'sicurezza_nis2': 'Sicurezza informatica',
    'generici': 'Generici',
}


# ─── Generatori di testo ──────────────────────────────────────────────────────

def schema_from_fields(fields):
    """Schema JSON di output (valori null, oggetti annidati per le chiavi con il punto)."""
    out = {}
    for key, ftype, _desc, *_ in fields:
        parts = key.split('.')
        node = out
        for p in parts[:-1]:
            node = node.setdefault(p, {})
        node[parts[-1]] = [] if ftype.startswith('array') else None
    return out


def extract_md(cat, country, lang):
    x = cat['extract']
    fields = x['fields']
    req = [f[0] for f in fields if len(f) > 3 and f[3]]
    lines = [f"# Skill: Estrazione campi — {cat['label']} ({country})", '', '## Role', x['role'], '',
             '## Context', x['context'], '', '## Task',
             f"Estrai i campi strutturati dal documento ({lang}).",
             '- Se un campo non è presente scrivi null: non inventare mai valori.',
             f"- Riporta nomi, indirizzi, oggetti e descrizioni nella lingua originale del documento ({lang}), senza tradurli.",
             '- Scrivi in italiano solo "reasoning", "anomalies" ed "extractionNotes".',
             '- Date in formato YYYY-MM-DD; importi come numero decimale (es. "1.234,56" → 1234.56).',
             '- Valuta la confidenza (0.0–1.0) dei campi obbligatori.', '', '## Fields']
    for key, ftype, desc, *rest in fields:
        lines.append(f"- {key}: {ftype} — {desc}{' (obbligatorio)' if rest and rest[0] else ''}")
    if x.get('rules'):
        lines += ['', '## Rules'] + [f'- {r}' for r in x['rules']]
    if x.get('example'):
        ex_in, ex_out = x['example']
        lines += ['', '## Examples', '', '### Esempio 1', f'Input: "{ex_in}"', 'Output:',
                  json.dumps(ex_out, ensure_ascii=False, indent=2)]
    schema = schema_from_fields(fields)
    schema['confidence'] = {k: 0.0 for k in req[:3]}
    schema['anomalies'] = []
    schema['reasoning'] = '...'
    schema['extractionNotes'] = None
    lines += ['', '## Output', 'Rispondi ESCLUSIVAMENTE con un oggetto JSON valido. Nessun testo prima o dopo.', 'Schema:',
              json.dumps(schema, ensure_ascii=False, indent=2), '']
    return '\n'.join(lines)


def altro_md(country, lang, currency):
    return f"""# Skill: Estrazione campi best-effort documento generico ({country})

## Role
Sei un esperto di analisi documentale della pubblica amministrazione ({country}).
Analizzi documenti in {lang} che non rientrano in nessuna categoria specifica (categoria "altro" o categorie generiche).

## Context
Questa skill è il fallback per i documenti senza skill dedicata.
L'obiettivo è estrarre comunque i campi più rilevanti presenti, anche senza schema fisso.

## Task
1. Identifica il tipo di documento (descrizione libera, nella lingua del documento)
2. Estrai i campi strutturati che riconosci
3. Identifica i soggetti coinvolti (persone, enti, aziende) con il loro identificativo fiscale
4. Estrai date (YYYY-MM-DD), importi (numero decimale, valuta {currency} se non indicata altrimenti) e riferimenti normativi
Riporta i valori nella lingua originale; scrivi in italiano solo "sintesi", "anomalies" ed "extractionNotes".

## Fields
- tipoDocumentoStimato: string — tipo di documento dedotto dal contenuto
- enteProduttore: string — ente o soggetto che ha prodotto il documento
- dataDocumento: string ISO 8601 — data principale del documento
- soggetti: array — lista soggetti con {{ tipo, nome, identificativoFiscale }}
- importi: array — lista importi con {{ valore, valuta, descrizione }}
- date: array — lista date con {{ valore, descrizione }}
- riferimentiNormativi: array — norme citate
- campiRilevati: object — altri campi strutturati identificati
- sintesi: string — sintesi in italiano in max 150 caratteri

## Output
Rispondi ESCLUSIVAMENTE con un oggetto JSON valido.
Schema: {{ "tipoDocumentoStimato": null, "enteProduttore": null, "dataDocumento": null, "soggetti": [], "importi": [], "date": [], "riferimentiNormativi": [], "campiRilevati": {{}}, "sintesi": null, "anomalies": [], "extractionNotes": null }}
"""


def classify_md(p):
    lines = [f"# Skill: Classificazione documenti PA ({p['country']})", '', '## Role', p['classifyRole'], '',
             '## Context', p['classifyContext'], '', '## Task',
             f"Analizza il testo estratto dal documento ({p['lang']}) e classificalo nella categoria più appropriata.",
             'Per ogni classificazione:',
             '1. Identifica gli indicatori chiave presenti nel testo (cita le formule nella lingua originale)',
             '2. Assegna la categoria con la confidenza (0.0–1.0)',
             '3. Fornisci una motivazione sintetica in italiano',
             '4. Se il testo è insufficiente o ambiguo, assegna "altro" con confidenza bassa',
             '', '## Categories']
    area = None
    for c in p['categories']:
        if c['area'] != area:
            area = c['area']
            lines += ['', f'### {AREA_TITLES[area]}']
        lines.append(f"- **{c['id']}**: {c['indicators']}")
    lines += ['', '## Rules',
              '- **CRITICO: Devi scegliere la categoria ESCLUSIVAMENTE tra le seguenti ID consentite:**',
              '{{categoriesList}}',
              '- NON inventare categorie che non sono in questo elenco. Se non trovi corrispondenza esatta, usa "altro".',
              '- Scegli UNA sola categoria, quella con il maggior numero di indicatori corrispondenti',
              '- La confidenza deve essere ≥ 0.85 per classificazioni certe; usa 0.5–0.84 per classificazioni probabili',
              '- Se il testo è inferiore a 100 caratteri o completamente illeggibile, usa "altro" con confidenza 0.1',
              '- "certificato" generico va usato SOLO se nessuna categoria specifica corrisponde',
              f"- Un documento in una lingua diversa dal {p['lang']} va classificato comunque per tipo di atto, se riconoscibile"]
    lines += [f'- {r}' for r in p['classifyRules']]
    lines += ['', '## Examples']
    for i, (title, text, out) in enumerate(p['classifyExamples'], 1):
        lines += ['', f'### Esempio {i} — {title}', f'Input: "{text}"', 'Output:', json.dumps(out, ensure_ascii=False, indent=2)]
    lines += ['', '## Output', 'Rispondi ESCLUSIVAMENTE con un oggetto JSON valido. Nessun testo prima o dopo.', 'Schema:',
              '{\n  "category": "id_categoria",\n  "confidence": 0.0-1.0,\n  "reasoning": "spiegazione sintetica della classificazione",\n  "keyIndicators": ["indicatore1", "indicatore2", "..."]\n}', '']
    return '\n'.join(lines)


def build(p):
    cats = p['categories']
    ids = [c['id'] for c in cats]
    assert len(ids) == len(set(ids)), 'id duplicati'
    assert 'altro' in ids
    pack = {
        'locale': p['locale'],
        'meta': {'name': p['name'], 'country': p['country'], 'language': p['lang']},
        'paContext': p['paContext'],
        'classifySkill': classify_md(p),
        'categories': [],
        'extractSkills': {},
    }
    for c in cats:
        has = 'extract' in c or c['id'] == 'altro'
        pack['categories'].append({'id': c['id'], 'label': c['label'], 'icon': c['icon'], 'area': c['area'], 'extractSkill': has})
        if c['id'] == 'altro':
            pack['extractSkills']['altro'] = altro_md(p['country'], p['lang'], p['currency'])
        elif 'extract' in c:
            pack['extractSkills'][c['id']] = extract_md(c, p['country'], p['lang'])
    os.makedirs(OUT_DIR, exist_ok=True)
    path = os.path.join(OUT_DIR, f"{p['locale']}.json")
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(pack, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print(f"✓ {path}: {len(cats)} categorie, {len(pack['extractSkills'])} skill di estrazione")


from pack_ro import RO  # noqa: E402
from pack_es import ES  # noqa: E402

if __name__ == '__main__':
    build(RO)
    build(ES)
