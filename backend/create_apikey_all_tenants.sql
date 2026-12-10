DO $$
DECLARE
    schema_name text;
BEGIN
    FOR schema_name IN 
        SELECT nspname FROM pg_namespace WHERE nspname LIKE 'tenant_%'
    LOOP
        EXECUTE format('
            SET search_path TO %I;
            
            CREATE TABLE IF NOT EXISTS "ApiKey" (
                "id" TEXT NOT NULL,
                "keyHash" TEXT NOT NULL,
                "name" TEXT NOT NULL,
                "userId" TEXT NOT NULL,
                "lastUsedAt" TIMESTAMP(3),
                "expiresAt" TIMESTAMP(3),
                "isActive" BOOLEAN NOT NULL DEFAULT true,
                "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

                CONSTRAINT "ApiKey_pkey" PRIMARY KEY ("id")
            );

            CREATE UNIQUE INDEX IF NOT EXISTS "ApiKey_keyHash_key" ON "ApiKey"("keyHash");
            CREATE INDEX IF NOT EXISTS "ApiKey_keyHash_idx" ON "ApiKey"("keyHash");
        ', schema_name);

        -- Try to add constraint
        BEGIN
            EXECUTE format('
                SET search_path TO %I;
                ALTER TABLE "ApiKey" ADD CONSTRAINT "ApiKey_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
            ', schema_name);
        EXCEPTION WHEN duplicate_object THEN
            -- Ignore if exists
        END;
        
        RAISE NOTICE 'Applied ApiKey to %', schema_name;
    END LOOP;
END
$$;
