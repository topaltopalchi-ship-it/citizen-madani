import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')

test('switching authenticated identities clears the previous account role and private data', () => {
  assert.match(app, /const \[authUserId, setAuthUserId\] = useState<string \| null>\(null\)/)
  assert.match(app, /const authIdentityRef = useRef<string \| null>\(null\)/)
  assert.match(app, /if \(authIdentityRef\.current !== nextUserId\) \{[\s\S]*?setProfile\(null\)[\s\S]*?setRequests\(\[\]\)[\s\S]*?setInboxMessages\(\[\]\)[\s\S]*?setAuditEntries\(\[\]\)/)
})

test('auth initialization uses the ordered Supabase session listener without a stale getSession race', () => {
  assert.match(app, /supabase\.auth\.onAuthStateChange/)
  assert.doesNotMatch(app, /supabase\.auth\.getSession\(\)/)
})

test('profile and role data loads are tied to the verified current auth identity', () => {
  assert.match(app, /if \(!supabase \|\| !authUserId\) return/)
  assert.match(app, /if \(!userId \|\| userId !== authUserId\) return/)
  assert.match(app, /\}, \[authUserId, profile\?\.role\]\)/)
})
