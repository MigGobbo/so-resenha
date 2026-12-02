# Só Resenha

Hub privado da turma IA25 do IFC Campus Camboriú, hospedado em Next.js.

## Rodar localmente

1. Instale Node.js LTS e Git.
2. Crie o arquivo local de configuração e preencha as credenciais do Supabase:

   ```powershell
   Copy-Item .env.example .env.local
   ```

3. Gere um segredo de sessão com:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"
   ```

4. No `.env.local`, configure `APP_SHARED_PASSWORD` com uma senha longa e exclusiva, `APP_SESSION_SECRET` com o valor gerado e as variáveis do Supabase abaixo.
5. Execute `supabase/schema.sql` no SQL Editor do seu projeto Supabase.
6. Instale as dependências e inicie o app:

   ```powershell
   npm install
   npm run dev
   ```

Abra http://localhost:3000.

## Publicar gratuitamente

O deploy usa GitHub, Vercel Hobby e Supabase Free. Não é necessário contratar serviços pagos.

1. Crie um projeto Supabase no plano Free e execute `supabase/schema.sql` no SQL Editor.
2. Em **Project Settings → API Keys**, copie a **Project URL** e a **Secret key** (`sb_secret_...`) para uso apenas como variável de ambiente do servidor. Não use a Publishable key no servidor e nunca use prefixo `NEXT_PUBLIC_` nessas variáveis.
3. Crie um repositório **privado** no GitHub e envie o código, sem `.env.local`, `.env` ou qualquer chave.
4. Importe esse repositório na Vercel e escolha o plano Hobby.
5. Em **Project Settings → Environment Variables**, cadastre:

   | Variável | Valor |
   | --- | --- |
   | `APP_SHARED_PASSWORD` | Senha longa que a turma usará para entrar |
   | `APP_SESSION_SECRET` | Segredo aleatório de pelo menos 32 caracteres |
   | `SUPABASE_URL` | Project URL do Supabase |
   | `SUPABASE_SECRET_KEY` | Secret key `sb_secret_...` do Supabase |

6. Faça o deploy e teste login, agenda, resenhas, confirmações, ResenhaPad e salas livres no endereço Vercel.

O login é validado no servidor e a sessão usa cookie `HttpOnly`, `Secure` em produção e `SameSite=Strict`. As rotas de dados também verificam a sessão. O banco bloqueia acesso direto por chaves públicas; somente o servidor acessa o estado compartilhado. A Secret key do Supabase dá acesso elevado e nunca deve ser publicada. Não publique essa chave, a senha da turma nem o segredo de sessão.

## Dados compartilhados

Agenda, resenhas, confirmações e branches do ResenhaPad são sincronizados pelo servidor com a tabela `app_state` no Supabase. Dados antigos salvos no navegador de quem entrar primeiro são migrados automaticamente quando o banco ainda estiver vazio. As salas livres continuam usando a consulta da grade oficial IFC já existente.

Sem as variáveis de ambiente configuradas, o app não autentica nem salva dados remotos. O build (`npm run build`) pode ser executado sem segredos.

## Scripts

```powershell
npm run dev
npm run lint
npm run build
npm start
```
