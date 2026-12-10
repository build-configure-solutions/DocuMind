import pg from 'pg';

async function check() {
  const url = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/documind';
  const pool = new pg.Pool({ connectionString: url });
  
  const testDocs = await pool.query('SELECT count(*) FROM test."Document"');
  console.log('Test schema Documents:', testDocs.rows);
  
  const tenantDocs = await pool.query('SELECT count(*) FROM public."Document"');
  console.log('Public schema Documents:', tenantDocs.rows);
  
  process.exit(0);
}
check().catch(console.error);
