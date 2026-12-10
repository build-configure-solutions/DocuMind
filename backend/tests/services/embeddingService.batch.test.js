import { EmbeddingService } from '../../src/services/embeddingService.js';

/**
 * SCALE-1a (v1.2) — regression del batching degli embeddings.
 * Hermetico: mocka il client OpenAI/Azure, nessuna dipendenza da DB o rete.
 */
describe('EmbeddingService.generateEmbeddingsBatch (SCALE-1a)', () => {
  /** Service con client mockato; `calls` raccoglie la dimensione di ogni richiesta. */
  function makeService(calls, createImpl) {
    const svc = new EmbeddingService();
    svc._model = 'test-model';
    svc._openai = {
      embeddings: {
        create:
          createImpl ||
          (async ({ input }) => {
            calls.push(input.length);
            // embedding fittizio = [lunghezza testo, index nello slice]
            return { data: input.map((t, i) => ({ index: i, embedding: [t.length, i] })) };
          }),
      },
    };
    return svc;
  }

  afterEach(() => {
    delete process.env.EMBEDDING_BATCH_SIZE;
    delete process.env.EMBEDDING_DISABLED;
  });

  test('ritorna i vettori allineati all\'ordine di input (batch unico)', async () => {
    const calls = [];
    const svc = makeService(calls);
    const res = await svc.generateEmbeddingsBatch(['aa', 'bbbb', 'c']);
    expect(calls).toEqual([3]); // una sola chiamata API
    expect(res).toEqual([
      [2, 0],
      [4, 1],
      [1, 2],
    ]);
  });

  test('batcha rispettando EMBEDDING_BATCH_SIZE e riallinea gli index per slice', async () => {
    process.env.EMBEDDING_BATCH_SIZE = '2';
    const calls = [];
    const svc = makeService(calls);
    const res = await svc.generateEmbeddingsBatch(['a', 'b', 'c', 'd', 'e']);
    expect(calls).toEqual([2, 2, 1]); // 5 input → 3 richieste (2+2+1)
    expect(res).toHaveLength(5);
    expect(res.every((v) => Array.isArray(v))).toBe(true);
  });

  test('input vuoto o non-array → []', async () => {
    const svc = makeService([]);
    expect(await svc.generateEmbeddingsBatch([])).toEqual([]);
    expect(await svc.generateEmbeddingsBatch(null)).toEqual([]);
  });

  test('isDisabled (BL-008) → array di null senza chiamare l\'API', async () => {
    process.env.EMBEDDING_DISABLED = 'true';
    const calls = [];
    const svc = makeService(calls);
    const res = await svc.generateEmbeddingsBatch(['a', 'b']);
    expect(res).toEqual([null, null]);
    expect(calls).toHaveLength(0);
  });

  test('uno slice fallito → null solo per quegli input, gli altri restano validi', async () => {
    process.env.EMBEDDING_BATCH_SIZE = '1';
    let n = 0;
    const svc = makeService([], async ({ input }) => {
      n++;
      if (n === 2) throw new Error('429 rate limit');
      return { data: input.map((t, i) => ({ index: i, embedding: [1] })) };
    });
    const res = await svc.generateEmbeddingsBatch(['a', 'b', 'c']);
    expect(res[0]).toEqual([1]);
    expect(res[1]).toBeNull(); // seconda richiesta fallita
    expect(res[2]).toEqual([1]);
  });

  test('tronca gli input lunghi a ~20k char', async () => {
    let received = null;
    const svc = makeService([], async ({ input }) => {
      received = input;
      return { data: input.map((t, i) => ({ index: i, embedding: [t.length] })) };
    });
    const long = 'x'.repeat(50000);
    await svc.generateEmbeddingsBatch([long]);
    expect(received[0].length).toBe(20000);
  });
});
