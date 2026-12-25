# Deploying to a server

`docker-compose.prod.yml` runs the whole site on one Linux server: the web app, the API, PostgreSQL, file storage (SeaweedFS) and Caddy. Only Caddy is open to the internet. It gets and renews the HTTPS certificates by itself.

`docker-compose.yml` is for local development only.

## What you need

- A Linux server with Docker and Compose v2.24.4 or newer. Building the images needs about 4 GB of memory; audio uploads need disk space.
- Ports 80 and 443 (TCP) open, plus 443 (UDP) for HTTP/3.
- A domain with three DNS records pointing at the server: `example.com`, `api.example.com` and `files.example.com`. Create them before the first start, or the certificates can't be issued.
- A [Resend](https://resend.com) API key with your sending domain verified. The API doesn't start without a key.

## First start

```bash
git clone <repository> audiobook && cd audiobook
cp .env.production.example .env.production
chmod 600 .env.production        # then fill it in; `openssl rand -hex 32` makes each secret
alias dc='docker compose -f docker-compose.prod.yml --env-file .env.production'

dc up -d --build
dc --profile setup run --rm seed # roles, genres and the super admin; safe to run again
dc ps                            # everything should say "healthy" or "Up"
```

Open `https://example.com` and sign in as the super admin. You can then remove `SUPER_ADMIN_PASSWORD` from `.env.production`.

## Updating

```bash
git pull
dc up -d --build
```

The `migrate` container applies database migrations before the API starts. Make a backup first. The site is briefly unavailable while containers are replaced.

`DOMAIN` and Google sign-in are built into the web app, so run the same command with `--build` after changing them.

`POSTGRES_PASSWORD` is only read when the database is first created. Changing it later in the file locks the API out unless you also change it inside PostgreSQL.

## Backups

Nothing is backed up automatically. Run these on a schedule and copy the files to another machine:

```bash
# Database
dc exec -T database sh -c 'pg_dump -Fc -U "$POSTGRES_USER" "$POSTGRES_DB"' > db-$(date +%F).dump

# Covers and audio (storage pauses for the copy)
dc stop seaweedfs
docker run --rm -v audiobook-prod_seaweedfs_data:/data:ro -v "$PWD":/backup alpine tar czf /backup/files-$(date +%F).tgz -C /data .
dc start seaweedfs
```

Restore the database into a running stack (this replaces what is there):

```bash
dc stop api
dc exec -T database sh -c 'pg_restore --clean --if-exists -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < db-2026-01-31.dump
dc start api
```

`dc down` keeps your data. `dc down -v` **deletes** the database, all files and the certificates.

## Troubleshooting

- `dc logs -f api` (or `web`, `caddy`) shows what a service is doing.
- Certificate errors: check that all three DNS records point at the server and that ports 80 and 443 are open.
- Behind another proxy such as Cloudflare, every visitor appears to have the proxy's address and shares one sign-in limit. Set Caddy's `trusted_proxies` option and use `{client_ip}` instead of `{remote_host}` in `deploy/Caddyfile`.
- This setup runs one copy of the API. Review limits and the import queue live in its memory, so don't scale it to several copies.
