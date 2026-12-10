import swaggerJsdoc from 'swagger-jsdoc';
import swaggerUi from 'swagger-ui-express';
import { authenticate, requireRole } from '../middleware/auth.js';

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'DocuMind AI - Enterprise API',
      version: '1.0.0',
      description: 'API protette per l\'integrazione M2M (SAS Viya, BI, ERP).',
    },
    servers: [
      {
        url: '/api/v1',
        description: 'V1 API Server',
      },
    ],
    components: {
      securitySchemes: {
        ApiKeyAuth: {
          type: 'apiKey',
          in: 'header',
          name: 'x-api-key',
          description: 'Inserisci la tua API Key (es. dm_live_...)',
        },
        TenantSlug: {
          type: 'apiKey',
          in: 'header',
          name: 'x-tenant-slug',
          description: 'Identificativo del Tenant (es. mase, md)',
        },
      },
    },
    security: [
      {
        ApiKeyAuth: [],
        TenantSlug: [],
      },
    ],
  },
  apis: ['./src/routes/enterprise.js'],
};

const specs = swaggerJsdoc(options);

export const setupSwagger = (app) => {
  // In produzione la documentazione API è protetta da autenticazione ADMIN.
  // In sviluppo è accessibile liberamente.
  const guards = process.env.NODE_ENV === 'production'
    ? [authenticate, requireRole('ADMIN')]
    : [];

  app.use(
    '/api/docs',
    ...guards,
    swaggerUi.serve,
    swaggerUi.setup(specs, {
      customSiteTitle: 'DocuMind AI API Documentation',
      customCss: '.swagger-ui .topbar { display: none }',
    })
  );
};
