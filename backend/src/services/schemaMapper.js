/**
 * schemaMapper.js
 * 
 * Servizio per analizzare l'extractionSchema dei Template
 * e per appiattire/normalizzare i JSON estratti, in modo da renderli adatti a export CSV o griglie.
 */

import { getLogger } from '../config/logger.js';

const log = getLogger('schemaMapper');

export class SchemaMapper {
  /**
   * Estrae e appiattisce le definizioni dei campi da un extractionSchema.
   * Se c'è un campo di tipo "array" di oggetti, crea le colonne con un pattern (es. arrayName_index_fieldName)
   * o se per l'esportazione CSV si vuole una singola stringa JSONified, mantiene il campo semplice.
   * 
   * In questa versione semplificata per il CSV:
   * 1. Iteriamo i campi definiti in schema.fields
   * 2. Costruiamo un elenco piatto di colonne.
   */
  static extractHeaders(extractionSchema) {
    if (!extractionSchema || !Array.isArray(extractionSchema.fields)) {
      return [];
    }

    const headers = [];

    const traverseFields = (fields, prefix = '') => {
      for (const field of fields) {
        const fieldName = prefix ? `${prefix}_${field.name}` : field.name;

        if (field.type === 'object' && Array.isArray(field.properties)) {
          // Ricorsione per oggetti annidati
          traverseFields(field.properties, fieldName);
        } else if (field.type === 'array' && field.items && field.items.type === 'object' && Array.isArray(field.items.properties)) {
          // Per gli array nel CSV, potremmo semplicemente estrarre il campo come stringa JSON, 
          // oppure prevedere max N elementi espansi.
          // In questo approccio, manteniamo una colonna singola che conterrà la stringa JSON per comodità di esportazione CSV,
          // altrimenti il numero di colonne per riga esploderebbe in modo imprevedibile.
          headers.push({
            id: fieldName,
            title: field.description || field.name,
            type: 'array',
            originalField: field
          });
        } else {
          // Campo primitivo
          headers.push({
            id: fieldName,
            title: field.description || field.name,
            type: field.type,
            originalField: field
          });
        }
      }
    };

    traverseFields(extractionSchema.fields);
    return headers;
  }

  /**
   * Estrae l'albero dei campi per la UI: i campi scalari/annidati restano foglie piatte,
   * mentre gli array di oggetti diventano nodi con `children` (i sotto-campi selezionabili).
   * L'id di un sotto-campo array usa il marcatore `arrayId[].subId`.
   */
  static extractFieldTree(extractionSchema) {
    if (!extractionSchema || !Array.isArray(extractionSchema.fields)) return [];
    const nodes = [];

    const leaves = (fields, prefix = '') => {
      const out = [];
      for (const field of fields) {
        const name = prefix ? `${prefix}_${field.name}` : field.name;
        if (field.type === 'object' && Array.isArray(field.properties)) {
          out.push(...leaves(field.properties, name));
        } else {
          out.push({ id: name, title: field.description || field.name, type: field.type });
        }
      }
      return out;
    };

    const traverse = (fields, prefix = '') => {
      for (const field of fields) {
        const name = prefix ? `${prefix}_${field.name}` : field.name;
        if (field.type === 'object' && Array.isArray(field.properties)) {
          traverse(field.properties, name);
        } else if (field.type === 'array' && field.items && field.items.type === 'object' && Array.isArray(field.items.properties)) {
          const children = leaves(field.items.properties).map(s => ({
            id: `${name}[].${s.id}`, subId: s.id, title: s.title, type: s.type,
          }));
          nodes.push({ id: name, title: field.description || field.name, type: 'array', isArray: true, children });
        } else {
          nodes.push({ id: name, title: field.description || field.name, type: field.type });
        }
      }
    };

    traverse(extractionSchema.fields);
    return nodes;
  }

  /** Appiattimento ricorsivo generico: oggetti -> chiavi `a_b`, array di oggetti -> anche `a_<i>_b`. */
  static _flattenObj(obj, prefix = '') {
    let flat = {};
    for (const [key, value] of Object.entries(obj)) {
      const newKey = prefix ? `${prefix}_${key}` : key;
      if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
        Object.assign(flat, SchemaMapper._flattenObj(value, newKey));
      } else if (Array.isArray(value)) {
        // L'array intero resta disponibile come stringa JSON in una singola cella...
        flat[newKey] = JSON.stringify(value);
        // ...e in più esplodiamo ogni elemento per indice (`a_0_b`, `a_1_b`, ...).
        value.forEach((el, i) => {
          if (el !== null && typeof el === 'object' && !Array.isArray(el)) {
            Object.assign(flat, SchemaMapper._flattenObj(el, `${newKey}_${i}`));
          } else {
            flat[`${newKey}_${i}`] = Array.isArray(el) ? JSON.stringify(el) : el;
          }
        });
      } else {
        flat[newKey] = value;
      }
    }
    return flat;
  }

  /** Mappa piatta completa dei campi estratti (inclusi gli indici degli array di oggetti). */
  static flattenAll(extractedFields) {
    if (!extractedFields || typeof extractedFields !== 'object') return {};
    return SchemaMapper._flattenObj(extractedFields);
  }

  /**
   * Appiattisce l'oggetto estratto dal documento sui soli `headers` richiesti.
   */
  static flattenDocument(extractedFields, headers) {
    if (!extractedFields || typeof extractedFields !== 'object') return {};
    const flatExtracted = SchemaMapper._flattenObj(extractedFields);
    const result = {};
    for (const header of headers) {
      result[header.id] = flatExtracted[header.id] !== undefined ? flatExtracted[header.id] : null;
    }
    return result;
  }

  static _inferType(v) {
    if (typeof v === 'number') return 'number';
    if (typeof v === 'boolean') return 'boolean';
    return 'string';
  }

  /** Foglie piatte di un oggetto (oggetti annidati ricorsivi, array -> singola foglia). */
  static _leafEntries(o, prefix, out) {
    for (const [key, value] of Object.entries(o)) {
      const id = prefix ? `${prefix}_${key}` : key;
      if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
        SchemaMapper._leafEntries(value, id, out);
      } else {
        out.push({ id, type: Array.isArray(value) ? 'array' : SchemaMapper._inferType(value) });
      }
    }
  }

  /**
   * Inferisce l'albero dei campi direttamente da un oggetto `extractedFields` (senza schema),
   * con la STESSA forma di extractFieldTree: gli array di oggetti diventano nodi con `children`.
   * Utile quando il template non definisce lo schema ma i documenti hanno dati estratti.
   */
  static inferFieldTree(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return [];
    const nodes = [];
    const walk = (o, prefix) => {
      for (const [key, value] of Object.entries(o)) {
        const id = prefix ? `${prefix}_${key}` : key;
        if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
          walk(value, id);
        } else if (Array.isArray(value)) {
          const objEls = value.filter(el => el !== null && typeof el === 'object' && !Array.isArray(el));
          if (objEls.length > 0) {
            const childMap = new Map();
            for (const el of objEls) {
              const subs = [];
              SchemaMapper._leafEntries(el, '', subs);
              for (const s of subs) {
                if (!childMap.has(s.id)) childMap.set(s.id, { id: `${id}[].${s.id}`, subId: s.id, title: s.id, type: s.type });
              }
            }
            nodes.push({ id, title: id, type: 'array', isArray: true, children: [...childMap.values()] });
          } else {
            nodes.push({ id, title: id, type: 'array' });
          }
        } else {
          nodes.push({ id, title: id, type: SchemaMapper._inferType(value) });
        }
      }
    };
    walk(obj, '');
    return nodes;
  }

  /**
   * Unisce due alberi di campi per id (base ha la precedenza sui metadati: titolo/tipo).
   * Per i nodi array unisce i `children`. Con `opts.markData` i campi presenti solo
   * in `extra` (e i child aggiunti) vengono marcati `fromData: true`.
   */
  static mergeFieldTrees(base, extra, opts = {}) {
    const byId = new Map();
    const order = [];
    const add = (node, isExtra) => {
      if (!byId.has(node.id)) {
        const copy = { ...node };
        if (node.children) copy.children = node.children.map(c => ({ ...c, ...(isExtra && opts.markData ? { fromData: true } : {}) }));
        if (isExtra && opts.markData) copy.fromData = true;
        byId.set(node.id, copy);
        order.push(node.id);
      } else {
        const existing = byId.get(node.id);
        if (existing.isArray && node.isArray && Array.isArray(existing.children)) {
          const childIds = new Set(existing.children.map(c => c.id));
          for (const c of (node.children || [])) {
            if (!childIds.has(c.id)) {
              existing.children.push({ ...c, ...(isExtra && opts.markData ? { fromData: true } : {}) });
              childIds.add(c.id);
            }
          }
        }
      }
    };
    for (const n of base) add(n, false);
    for (const n of extra) add(n, true);
    return order.map(id => byId.get(id));
  }
}
