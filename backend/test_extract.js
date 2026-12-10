import dotenv from 'dotenv';
dotenv.config({ path: '../.env' });
import { tenantManager } from './src/services/tenantManager.js';
import { tenantContext } from './src/context.js';
import { ExtractorService } from './src/services/extractorService.js';

async function test() {
  const { prisma, pool } = await tenantManager.getTenantClient('test');
  
  tenantContext.run({ prisma, pool, tenantSlug: 'test' }, async () => {
    try {
      const docs = await prisma.document.findMany({
        where: { templateId: { not: null } },
        orderBy: { updatedAt: 'desc' },
        take: 1
      });
      
      if (docs.length === 0) {
        console.log('No documents found');
        return;
      }
      const doc = docs[0];
      console.log('Testing extraction for document:', doc.id);
      
      const extractor = new ExtractorService('openai', { model: 'gpt-4o' });
      
      // Monkey patch the completeJSON to just log prompts and NOT make API calls
      extractor.provider.completeJSON = async (userPrompt, schema, options) => {
        console.log("=== SYSTEM PROMPT ===");
        console.log(options.systemPrompt);
        console.log("=== USER PROMPT HEAD (first 500 chars) ===");
        console.log(userPrompt.substring(0, 500));
        console.log("=== STRATEGY USED ===");
        
        return { data: { dummy: 'data' }, usage: { inputTokens: 100 } };
      };
      
      await extractor.extract(doc.id, { strategy: 'AUTO' });
      console.log('Test complete');
    } catch (err) {
      console.error(err);
    }
  });
}

test();
