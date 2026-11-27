# Publicando o AgroCaixa na internet

Modelo de deploy para **uma VPS Debian** com HTTPS automático, serviço systemd e backup diário.

## O que é instalado

| Arquivo | Função |
|---|---|
| `Caddyfile` | Termina HTTPS (Let's Encrypt) e proxy para `127.0.0.1:3000` |
| `agrocaixa.service` | Mantém o Node rodando, com ambiente de produção |
| `setup-server.sh` | Instala Node 24, Caddy, Copia o app, cria usuário e agenda backups |

O Node **não** é exposto diretamente. Ele continua em `127.0.0.1:3000`; o Caddy faz o proxy. O `X-Forwarded-For` enviado pelo Caddy é usado pelo servidor para não tratar visitantes remotos como “própria máquina”. O modo demo vem desativado por `AGROCAIXA_SOCIAL_DEMO=0`.

## Como usar

Numa VPS Debian limpa, como `root`:

```bash
# No seu computador, envie a pasta do app (sem o data/ local)
scp -r /caminho/agrocaixa root@IP_DA_VPS:/tmp/agrocaixa

# Na VPS
cd /tmp/agrocaixa
bash deploy/setup-server.sh agrocaixa.seudominio.com
```

Se o app já estiver em `/opt/agrocaixa`, basta rodar o script de novo dentro dele.

Depois:

1. Aponte o DNS de `agrocaixa.seudominio.com` para o IP da VPS.
2. Libere apenas `80`, `443` e SSH (de preferência só para o seu IP).
3. Abra `https://agrocaixa.seudominio.com` e crie o primeiro administrador.
4. Configure os provedores sociais com estes callbacks:

```text
https://agrocaixa.seudominio.com/api/auth/social/google/callback
https://agrocaixa.seudominio.com/api/auth/social/apple/callback
```

5. Confira a saúde do serviço:

```bash
curl -fsS https://agrocaixa.seudominio.com/api/health
systemctl status agrocaixa
```

## Backup

O script agenda às 03h:

- `sqlite3 .backup` do banco em `/var/backups/agrocaixa/`;
- cópia de `.oauth-key` e `certificates/`;
- remoção de arquivos com mais de 30 dias.

**Importante:** copie esses arquivos para um destino externo cifrado (Borg, restic, Storage Box, S3 etc.) e teste uma restauração. Sem `.oauth-key`, os segredos OAuth cifrados não podem ser lidos.

## Observações

- Use **uma única instância**. Sessões e dados vivem no SQLite; load balancer com várias cópias exigiria armazenamento compartilhado ou migração para Postgres.
- Não copie o `data/` do seu computador para a VPS em um primeiro deploy: o primeiro acesso deve começar vazio. Se quiser trazer os dados, use **Baixar backup** e **Restaurar backup** pela interface.
- Em Docker, use `HOST=0.0.0.0` dentro do container e mantenha o proxy definindo `X-Forwarded-For`/`X-Forwarded-Proto`. O servidor já diferencia corretamente o IP original.
- A versão de Node precisa ser a mesma usada no desenvolvimento (`24.x`), pois o app usa `node:sqlite`.
