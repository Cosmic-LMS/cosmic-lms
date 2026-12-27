import { describe, it, expect } from 'bun:test'
import { validateQuery, parseDatabaseUrl } from '../../../src/lib/sql/sql-security'

describe('SQL Security Service', () => {
  describe('validateQuery()', () => {
    describe('valid queries', () => {
      it('should allow simple SELECT query', () => {
        const result = validateQuery('SELECT * FROM users')
        expect(result.isValid).toBe(true)
      })

      it('should allow SELECT with WHERE clause', () => {
        const result = validateQuery('SELECT id, name FROM users WHERE active = true')
        expect(result.isValid).toBe(true)
      })

      it('should allow SELECT with JOIN', () => {
        const result = validateQuery('SELECT u.name, o.total FROM users u JOIN orders o ON u.id = o.user_id')
        expect(result.isValid).toBe(true)
      })

      it('should allow SELECT with aggregations', () => {
        const result = validateQuery('SELECT COUNT(*), SUM(amount) FROM orders GROUP BY user_id')
        expect(result.isValid).toBe(true)
      })

      it('should allow SELECT with subquery', () => {
        const result = validateQuery('SELECT * FROM users WHERE id IN (SELECT user_id FROM orders)')
        expect(result.isValid).toBe(true)
      })

      it('should allow SELECT with LIMIT', () => {
        const result = validateQuery('SELECT * FROM users LIMIT 10')
        expect(result.isValid).toBe(true)
      })

      it('should allow SELECT with ORDER BY', () => {
        const result = validateQuery('SELECT * FROM users ORDER BY created_at DESC')
        expect(result.isValid).toBe(true)
      })

      it('should allow CTE (WITH clause)', () => {
        const result = validateQuery('WITH active_users AS (SELECT * FROM users WHERE active = true) SELECT * FROM active_users')
        expect(result.isValid).toBe(true)
      })

      it('should allow trailing semicolon', () => {
        const result = validateQuery('SELECT * FROM users;')
        expect(result.isValid).toBe(true)
      })

      it('should allow whitespace around query', () => {
        const result = validateQuery('   SELECT * FROM users   ')
        expect(result.isValid).toBe(true)
      })
    })

    describe('invalid queries', () => {
      it('should reject empty query', () => {
        const result = validateQuery('')
        expect(result.isValid).toBe(false)
        expect(result.error).toContain('empty')
      })

      it('should reject whitespace-only query', () => {
        const result = validateQuery('   ')
        expect(result.isValid).toBe(false)
      })

      it('should reject INSERT statement', () => {
        const result = validateQuery("INSERT INTO users (name) VALUES ('test')")
        expect(result.isValid).toBe(false)
        expect(result.error).toContain('SELECT')
      })

      it('should reject UPDATE statement', () => {
        const result = validateQuery("UPDATE users SET name = 'test' WHERE id = 1")
        expect(result.isValid).toBe(false)
      })

      it('should reject DELETE statement', () => {
        const result = validateQuery('DELETE FROM users WHERE id = 1')
        expect(result.isValid).toBe(false)
      })

      it('should reject DROP statement', () => {
        const result = validateQuery('DROP TABLE users')
        expect(result.isValid).toBe(false)
      })

      it('should reject CREATE statement', () => {
        const result = validateQuery('CREATE TABLE test (id INT)')
        expect(result.isValid).toBe(false)
      })

      it('should reject ALTER statement', () => {
        const result = validateQuery('ALTER TABLE users ADD COLUMN email VARCHAR(255)')
        expect(result.isValid).toBe(false)
      })

      it('should reject TRUNCATE statement', () => {
        const result = validateQuery('TRUNCATE TABLE users')
        expect(result.isValid).toBe(false)
      })

      it('should reject GRANT statement', () => {
        const result = validateQuery('GRANT ALL ON users TO admin')
        expect(result.isValid).toBe(false)
      })

      it('should reject REVOKE statement', () => {
        const result = validateQuery('REVOKE ALL ON users FROM admin')
        expect(result.isValid).toBe(false)
      })

      it('should reject multiple statements', () => {
        const result = validateQuery('SELECT * FROM users; SELECT * FROM orders')
        expect(result.isValid).toBe(false)
        expect(result.error).toContain('Multiple')
      })

      it('should reject EXECUTE command', () => {
        const result = validateQuery("EXECUTE my_proc()")
        expect(result.isValid).toBe(false)
      })

      it('should reject CALL command', () => {
        const result = validateQuery("CALL my_procedure()")
        expect(result.isValid).toBe(false)
      })

      it('should reject SET ROLE', () => {
        const result = validateQuery('SET ROLE admin')
        expect(result.isValid).toBe(false)
      })

      it('should reject pg_read_file', () => {
        const result = validateQuery("SELECT pg_read_file('/etc/passwd')")
        expect(result.isValid).toBe(false)
      })

      it('should reject pg_terminate_backend', () => {
        const result = validateQuery('SELECT pg_terminate_backend(1234)')
        expect(result.isValid).toBe(false)
      })
    })

    describe('case insensitivity', () => {
      it('should allow lowercase SELECT', () => {
        const result = validateQuery('select * from users')
        expect(result.isValid).toBe(true)
      })

      it('should reject lowercase INSERT', () => {
        const result = validateQuery("insert into users (name) values ('test')")
        expect(result.isValid).toBe(false)
      })

      it('should reject mixed case DROP', () => {
        const result = validateQuery('DrOp TaBlE users')
        expect(result.isValid).toBe(false)
      })
    })
  })

  describe('parseDatabaseUrl()', () => {
    describe('valid URLs', () => {
      it('should parse full PostgreSQL URL', () => {
        const result = parseDatabaseUrl('postgresql://user:password@host.example.com:5432/mydb')
        expect(result.host).toBe('host.example.com')
        expect(result.port).toBe(5432)
        expect(result.database).toBe('mydb')
        expect(result.user).toBe('user')
        expect(result.password).toBe('password')
        expect(result.sslMode).toBe('prefer')
      })

      it('should parse postgres:// scheme', () => {
        const result = parseDatabaseUrl('postgres://user:pass@localhost/db')
        expect(result.host).toBe('localhost')
        expect(result.database).toBe('db')
      })

      it('should use default port when not specified', () => {
        const result = parseDatabaseUrl('postgresql://user:pass@localhost/db')
        expect(result.port).toBe(5432)
      })

      it('should parse sslmode=require', () => {
        const result = parseDatabaseUrl('postgresql://user:pass@localhost/db?sslmode=require')
        expect(result.sslMode).toBe('require')
      })

      it('should parse sslmode=disable', () => {
        const result = parseDatabaseUrl('postgresql://user:pass@localhost/db?sslmode=disable')
        expect(result.sslMode).toBe('disable')
      })

      it('should parse ssl=true as require', () => {
        const result = parseDatabaseUrl('postgresql://user:pass@localhost/db?ssl=true')
        expect(result.sslMode).toBe('require')
      })

      it('should URL-decode password', () => {
        const result = parseDatabaseUrl('postgresql://user:pass%40word@localhost/db')
        expect(result.password).toBe('pass@word')
      })

      it('should URL-decode username', () => {
        const result = parseDatabaseUrl('postgresql://user%40domain:pass@localhost/db')
        expect(result.user).toBe('user@domain')
      })

      it('should handle password with special characters', () => {
        const result = parseDatabaseUrl('postgresql://user:p%23ss%26w%3Drd@localhost/db')
        expect(result.password).toBe('p#ss&w=rd')
      })
    })

    describe('invalid URLs', () => {
      it('should reject mysql:// scheme', () => {
        expect(() => parseDatabaseUrl('mysql://user:pass@localhost/db')).toThrow('Invalid database URL')
      })

      it('should reject http:// scheme', () => {
        expect(() => parseDatabaseUrl('http://localhost/db')).toThrow('Invalid database URL')
      })

      it('should reject URL without host', () => {
        expect(() => parseDatabaseUrl('postgresql:///db')).toThrow()
      })

      it('should reject URL without database', () => {
        expect(() => parseDatabaseUrl('postgresql://user:pass@localhost/')).toThrow()
      })

      it('should reject URL without username', () => {
        expect(() => parseDatabaseUrl('postgresql://:pass@localhost/db')).toThrow()
      })

      it('should reject URL without password', () => {
        expect(() => parseDatabaseUrl('postgresql://user:@localhost/db')).toThrow()
      })

      it('should reject malformed URL', () => {
        expect(() => parseDatabaseUrl('not a url at all')).toThrow()
      })

      it('should reject empty string', () => {
        expect(() => parseDatabaseUrl('')).toThrow('Invalid database URL')
      })
    })
  })
})
