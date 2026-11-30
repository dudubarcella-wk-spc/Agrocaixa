# AgroCaixa — gestão financeira da fazenda

Aplicativo em português para controlar a fazenda: lavoura, safras, bovinos, ovinos, máquinas, combustível, **manutenção preventiva**, despesas e boletos, além de **contratos de comercialização, painel ambiental/CAR, relatórios gerenciais e checklists de boas práticas**. Interface em HTML, CSS e JavaScript puro, com **banco SQLite e login** quando executado pelo servidor local incluso.

## Links do projeto

- **Código-fonte:** [github.com/dudubarcella-wk-spc/Agrocaixa](https://github.com/dudubarcella-wk-spc/Agrocaixa)
- **Prévia online (GitHub Pages, somente interface):** [dudubarcella-wk-spc.github.io/Agrocaixa](https://dudubarcella-wk-spc.github.io/Agrocaixa/)
- **Servidor local:** `http://127.0.0.1:3000`

> A prévia do GitHub Pages mostra a interface em modo local (`localStorage`). Login, SQLite e integrações exigem o servidor Node ou a VPS em [`deploy/`](deploy/).

## Dois modos de uso

### 1) Modo local (sem servidor)

Abra o `index.html` no navegador. Não precisa de instalação, build ou internet. Os dados ficam no `localStorage` do navegador. O primeiro acesso começa vazio; para ver a fazenda ilustrativa, use **Configurações → Restaurar exemplo**.

### 2) Modo servidor (recomendado — SQLite + login + APIs)

```bash
node server.js
# acesse http://127.0.0.1:3000
```

Requer **Node.js 24** (testado na v24.14). Em versões 22.x pode ser necessário habilitar o módulo experimental: `node --experimental-sqlite server.js`.

Na primeira vez, a tela de acesso pede nome, usuário e senha (mínimo de 8 caracteres). Depois disso, basta entrar. A sessão continua válida até expirar ou até você sair; contas novas começam com os cadastros vazios. Nesse modo:

- Os cadastros são gravados em `data/agrocaixa.db` (SQLite), não apenas no navegador;
- O acesso é protegido por senha com hash `scrypt`, sessão em cookie `HttpOnly` e limite de tentativas;
- O painel mostra **clima**, **previsão do tempo** e **cotações** ao vivo;
- O backup em arquivo `.json` continua disponível, e o servidor mantém até 12 pontos de restauração.

Variáveis de ambiente opcionais:

| Variável | Padrão | O que faz |
| --- | --- | --- |
| `PORT` | `3000` | Porta HTTP |
| `HOST` | `127.0.0.1` | Endereço de escuta |
| `AGROCAIXA_DB` | `data/agrocaixa.db` | Caminho do banco SQLite |
| `AGROCAIXA_SEFAZ_CERT` | — | Carrega automaticamente um `.pfx` na primeira inicialização (testes/automação) |
| `AGROCAIXA_SEFAZ_PASSWORD` | — | Senha do `.pfx` carregado por variável de ambiente |
| `AGROCAIXA_SEFAZ_UF` | `SC` | UF do certificado carregado por variável de ambiente |
| `AGROCAIXA_SEFAZ_ENV` | `2` | `1` = produção, `2` = homologação |
| `AGROCAIXA_SEFAZ_CA` | — | PEM da CA da SEFAZ, caso não esteja no pacote de CAs do Node |
| `AGROCAIXA_SEFAZ_ENDPOINT` | — | Sobrescreve o endpoint (somente para testes locais com mock) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | — | Credenciais reais do Google (o secret é opcional em cliente "Desktop") |
| `APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY_PATH` | — | Credenciais reais da Apple |
| `AGROCAIXA_SOCIAL_DEMO` | `1` | `0` desativa o login demonstração com Google/Apple |
| `AGROCAIXA_BASE_URL` | origem da requisição | URI base usada no retorno OAuth |
| `AGROCAIXA_GOOGLE_AUTH_URL`, `AGROCAIXA_GOOGLE_TOKEN_URL`, `AGROCAIXA_GOOGLE_JWKS_URL` (e equivalentes `APPLE`) | URLs oficiais | Sobrescreve endpoints OAuth/OIDC (testes com mock) |

Exemplo: `PORT=8080 AGROCAIXA_DB=/var/lib/agrocaixa/dados.db node server.js`.

### Login com Google ou Apple

Na tela de acesso há os botões **Entrar com Google** e **Entrar com Apple**:

- **Sem credenciais cadastradas:** entram com um clique em uma conta de **demonstração** (rótulo "demo" no botão). Não é autenticação real do Google/Apple — serve para conhecer o app sem criar senha. A conta demo começa vazia e lê/grava apenas num estado separado; nunca acessa os dados da sua fazenda nem carrega o exemplo automático;
- **Com credenciais cadastradas:** abre o login real do provedor, valida o `id_token` assinado (JWKS do próprio provedor) e cria a sessão no AgroCaixa. A conta é vinculada por um identificador opaco, sem guardar a senha do provedor.

Para cadastrar as credenciais reais, abra **Cadastrar credenciais Google/Apple** na própria tela de login e informe:

| Campo | Google | Apple |
| --- | --- | --- |
| Client ID | Sim (Console → Credenciais → Cliente OAuth) | Sim (Developer → **Services ID**) |
| Client secret | Opcional (cliente Web) | Gerado automaticamente com Team ID + Key ID + chave `.p8` |
| Team ID / Key ID / chave `.p8` | — | Sim |

Autorize como URI de retorno (substitua a porta se trocar `PORT`):

```
http://127.0.0.1:3000/api/auth/social/google/callback
http://127.0.0.1:3000/api/auth/social/apple/callback
```

As credenciais ficam no SQLite local: Client ID em texto, secret/chave `.p8` cifrados com AES-256-GCM e chave em `data/.oauth-key` (`0600`). O servidor nunca devolve o secret ao navegador. O fluxo usa **OAuth 2.0 com authorization code + PKCE**; o `state` é um identificador opaco, de uso único e válido por 10 minutos, guardado apenas na memória do servidor — o `code_verifier` do PKCE nunca aparece na URL. A Apple responde via `form_post`. Antes do primeiro login, o cadastro de credenciais só é aceito pela própria máquina (loopback). Para testes automatizados, os endpoints podem ser apontados para um mock pelas variáveis de ambiente acima.

> O modo demonstração existe para conveniência em uso local e usa um sandbox isolado. Se você quer que o botão exija de fato a sua conta Google/Apple, cadastre as credenciais reais (ou defina `AGROCAIXA_SOCIAL_DEMO=0`).

Se esquecer a senha, no computador onde o servidor está instalado:

```bash
node server.js --reset-password    # pede usuário e nova senha
# ou: node server.js --reset-password joao novaSenha123
```

Todas as sessões daquele usuário são encerradas.

## Integrações (modo servidor)

| Dado | Fonte | Uso no app |
| --- | --- | --- |
| Clima atual e previsão de 7 dias | [Open-Meteo](https://open-meteo.com/) | Cartão "Clima na fazenda", com temperatura, chuva, vento e dica de manejo |
| Localização da cidade | Open-Meteo Geocoding | Preenche latitude/longitude nas configurações |
| Dólar comercial | [AwesomeAPI](https://awesomeapi.com.br/) | Converte as cotações internacionais para reais |
| Futuros de soja, milho e trigo | CBOT via Yahoo Finance | Preço estimado por saca (R$) no cartão "Cotações do dia" e nos campos de preço da saca |

Nos formulários de **talhão** e **safra passada**, o botão **Cotação** preenche o preço da saca com o valor atual da cultura escolhida (soja, milho ou trigo). Em safras fechadas, confira o preço realizado na época — a cotação de hoje é apenas referência.

As respostas ficam em cache (10 a 15 minutos) para evitar requisições repetidas. Se uma API falhar, o último dado válido é aproveitado; se nunca houve dado, o cartão mostra uma mensagem de erro com botão de tentar de novo. **O aplicativo continua funcionando normalmente sem internet**, apenas sem esses dados dinâmicos.

> As cotações são referência internacional convertida pelo dólar. Não incluem frete, impostos, prêmio de qualidade nem negociação local.

### NFC-e / SEFAZ (conciliação de notas)

A aba **NFC-e / SEFAZ** funciona **sem certificado**. Há duas formas de consultar:

1. **Só com a chave de 44 dígitos:** o app identifica a UF pelos dois primeiros dígitos e abre a **consulta pública oficial daquela SEFAZ** (pode pedir captcha);
2. **Com o XML da nota** (arquivo ou texto colado): o app lê na hora emitente, itens, valores, impostos e CFOP/CSOSN, sem precisar de certificado nem de internet externa.

O **certificado A1 é opcional**: se você configurar um `.pfx`/`.p12`, as consultas passam a ser confirmadas **diretamente nos Web Services da SEFAZ** (sem abrir site e sem captcha).

**Como configurar o certificado (opcional):**

1. Abra a aba **NFC-e / SEFAZ** (modo servidor) e clique em **Configurar certificado (opcional)**;
2. Escolha a **UF** do certificado e o **ambiente** (homologação para testes, produção para notas reais);
3. Selecione o arquivo `.pfx` e informe a senha de instalação;
4. Clique em **Testar conexão** para confirmar que o autorizador da sua UF está operando.

**O que é possível fazer:**

- **Consultar nota** pela chave (abre a consulta pública) ou colando/importando o XML (leitura local imediata);
- Ver **situação na SEFAZ** (quando há certificado), protocolo, emitente, valores, impostos, itens (CFOP/CSOSN) e eventos;
- **Conciliar com despesas**: o app sugere lançamentos por valor, data e descrição; você escolhe a despesa ou cria uma nova a partir da nota;
- Acompanhar as **notas conciliadas** e o vínculo com cada despesa.

**Segurança:** a pasta `data/certificates/` tem permissão `0700` e os arquivos de certificado `0600`; a senha é criptografada com AES-256-GCM e a chave em `data/.sefaz-key` (`0600`). A senha **nunca** é enviada de volta ao navegador. A conexão usa TLS mútuo (mTLS) com verificação de certificado — a SEFAZ exige certificado digital, mas **consulta de situação e status não exigem assinatura XML**.

**Endpoints:** compilados dos catálogos oficiais do projeto [nfephp/sped-nfe](https://github.com/nfephp-org/sped-nfe) para modelo 55 (NF-e) e 65 (NFC-e), incluindo autorizadores SVRS/SVAN. `NFeConsultaProtocolo4` e `NFeStatusServico4`, SOAP 1.2. Se a CA da sua UF não estiver no pacote do Node, use `AGROCAIXA_SEFAZ_CA` com o PEM da cadeia ICP-Brasil.

> Limitação: a consulta pública estadual é um site oficial que pode pedir captcha — o app abre a página correta, mas a leitura automática exige o XML. Esta integração **consulta e concilia** notas; não emite, cancela nem assina XML. A emissão exige assinatura XMLDSig e um web service de autorização, fora do escopo deste módulo.

## O que tem em cada aba

| Aba | O que faz |
| --- | --- |
| **Visão geral** | Resultado da fazenda, clima e cotações, alertas, despesas por categoria e resumo de cada setor. |
| **Lavoura** | Talhões com hectares, cultura, safra, produtividade, preço da saca e custos. Filtro por safra e atalho para o comparativo. |
| **Safras** | Compara a safra atual (calculada dos talhões) com safras passadas cadastradas: lucro, produtividade, custo por hectare, margem e evolução entre períodos. |
| **Bovinos / Ovinos** | Lotes com peso de entrada/atual, rendimento de carcaça, preço da arroba e custos. Calcula arrobas, GMD, lucro por arroba e por kg. |
| **Máquinas** | Frota com revisão, horímetro, tanque e intervalo da preventiva. Registra abastecimentos e soma os litros. |
| **Manutenção preventiva** | Ordens de serviço por máquina, revisões por horas/calendário, custo de peças e mão de obra, dias parados e custo por hora trabalhada. |
| **Despesas** | Todos os custos em um só lugar. Custos dos setores entram automaticamente; despesas gerais podem ser lançadas manualmente. |
| **Boletos** | Contas a pagar com fornecedor, valor e vencimento. Avisa atrasos e vencimentos próximos; marca como pago com um clique. |
| **Fluxo de caixa** | Projeção de entradas e saídas a partir do saldo inicial: mostra o que já aconteceu e o que está previsto, saldo acumulado, mês mais apertado e aviso de ruptura. Exporta CSV e imprime/PDF. |
| **Comercialização** | Contratos a termo de venda/compra: produto, quantidade, unidade, preço, contratado e prazo de entrega. Mostra valor previsto, prazos e status (em aberto, entregue, cancelado). |
| **Ambiental / CAR** | Número do CAR, área total e produtiva, APP, Reserva Legal, vegetação nativa, ILP e certificações, com distribuição das áreas e indicadores. |
| **Checklists** | Modelos prontos (sanidade, insumos, regularidade ambiental, máquinas e fechamento mensal) ou personalizados, com itens marcáveis e progresso. |
| **Estoque de insumos** | Saldo, valor parado, estoque mínimo e validade de sementes, fertilizantes, agrotóxicos, ração etc., com entradas, saídas e baixa automática do saldo. |
| **Relatórios** | Resumo gerencial do período com receita, despesas, saldo, contratos em aberto e detalhamento por categoria; exporta CSV e imprime/PDF. |
| **NFC-e / SEFAZ** | Consulta notas (55/65) pela chave ou pelo XML, sem exigir certificado, e concilia com as despesas. O certificado A1 é opcional. |
| **Usuários e permissões** | No modo servidor, cria contas, escolhe o perfil de cada pessoa e ativa/desativa o acesso. Somente administradores entram aqui. |
| **Trilha de auditoria** | Histórico de entradas e alterações, com quem fez cada mudança e o valor antes/depois de cada campo. Filtra por ação, área e texto; exporta CSV. |

## Fase 4 — comercialização, meio ambiente e rotina

### Contratos a termo

Em **Comercialização**, cada contrato registra tipo (venda ou compra), safra, produto, quantidade, unidade (saca, arroba, kg, tonelada ou litro), preço unitário, com quem foi fechado, data do contrato e previsão de entrega. O valor previsto é `quantidade × preço unitário`.

O filtro mostra todos, abertos, entregues ou cancelados. Contratos abertos com entrega próxima (até 7 dias) ou vencida ganham destaque; a tela também soma o valor previsto dos contratos em aberto. **Marcar como entregue** muda o status — o valor é uma previsão, não uma receita realizada, e por isso não entra no resultado da lavoura ou do rebanho. O botão de liquidação registra data do recebimento/pagamento, valor e nota fiscal; a parte liquidada vira movimento **realizado** no Fluxo de caixa e o restante continua previsto para a data de entrega.

### Fluxo de caixa projetado

A aba **Fluxo de caixa** (`#/fluxo-caixa`) cruza despesas, boletos, contratos, manutenções e lançamentos manuais numa única linha do tempo. Em **Parâmetros** você define o saldo inicial, a data base, o horizonte (7 a 365 dias) e a antecedência do aviso de ruptura. A partir da data base, o app separa **realizado** (até hoje) de **previsto** (daí até o fim do horizonte), calcula o saldo acumulado de cada movimento e destaca o menor saldo e sua data.

As ordens de serviço concluídas entram como saída realizada na data da conclusão; as abertas com custo informado aparecem como saída prevista. Lançamentos manuais podem ser únicos, mensais, trimestrais, semestrais ou anuais, com data limite opcional. Contratos liquidados não são contados duas vezes: o valor recebido aparece na data da liquidação e o saldo restante segue na data de entrega. Boletos pagos entram como realize na data do pagamento; os demais entram como saída prevista no vencimento. A visão geral ganha um alerta quando o saldo projetado fica negativo dentro do horizonte. A tabela filtra por situação, tipo e origem, e **Baixar CSV** / **Imprimir / PDF** usam os mesmos movimentos exibidos na projeção.

### Estoque de insumos

A aba **Estoque de insumos** (`#/estoque`) cadastra sementes, fertilizantes, agrotóxicos, ração, medicamentos, combustível e peças com unidade, saldo atual, quantidade mínima, preço unitário, validade, fornecedor e local de guarda. O valor em estoque é `saldo × preço unitário`; o painel destaca itens abaixo do mínimo e com validade vencida ou próxima (30 dias), e a visão geral ganha alertas correspondentes.

**Movimentar** registra entradas e saídas com data, nota fiscal, origem/destino e observação. A entrada aumenta o saldo, a saída diminui e não permite retirar mais do que existe; o preço informado na entrada passa a ser o preço unitário do item. Opcionalmente, a compra também é lançada em **Despesas** com a categoria do insumo. O histórico das últimas movimentações aparece no rodapé da tela. Filtros por categoria e situação, busca por nome/fornecedor e **Baixar CSV** completam o módulo.

### Manutenção preventiva

Na aba **Manutenção preventiva** (`#/manutencao`) cada máquina tem um plano com intervalo em **horas de uso** e em **dias** (configurados no cadastro da máquina, padrão 250 h / 365 dias). A revisão vence pelo que acontecer primeiro. O cartão mostra a próxima data/hora, o progresso até a revisão e a situação: em dia, próxima (30 dias ou 50 horas) ou atrasada. A visão geral e a aba Máquinas recebem os alertas correspondentes.

Cada **ordem de serviço** registra tipo (preventiva, corretiva ou revisão geral), descrição, abertura, conclusão, horímetro antes/depois, peças, mão de obra, responsável e nota fiscal. Ao **concluir**, uma preventiva atualiza automaticamente a última revisão e o horímetro da máquina e reinicia o plano. O painel resume preventivas atrasadas, OS em aberto, custo em 12 meses, horas apuradas, dias de parada e custo por hora trabalhada. A tabela filtra por situação, tipo e máquina e exporta CSV.

Os custos das OS concluídas aparecem em **Despesas → Manutenção**, nos **Relatórios** e no **Fluxo de caixa**; as OS abertas entram no fluxo como saída prevista. Não há duplicidade: a OS é a única origem do lançamento. Reabrir uma OS remove a conclusão e devolve o plano à revisão anterior.

### Painel ambiental / CAR

Em **Ambiental / CAR**, informe o número do CAR, as áreas da propriedade e as certificações/programas (por exemplo, RTRS ou orgânico). O painel mostra a distribuição de produtiva, APP, Reserva Legal e outras áreas, além da participação de cada uma na área total. Os valores são informados pelo produtor — o app não faz validação de órgão ambiental nem substitui o CAR oficial.

### Relatórios e pontos de restauração

Em **Relatórios**, escolha o período (mês atual, 3, 6 ou 12 meses, ano atual ou todo o período). O resumo traz receita das lavouras e rebanhos, despesas do período, saldo estimado, valor dos contratos em aberto e despesas por categoria. **Baixar CSV** gera uma planilha compatível com Excel; **Imprimir / PDF** abre uma versão formatada para impressão.

Ainda no modo servidor, **Salvar ponto** cria um ponto de restauração nomeado (limite de 12 por usuário). Restaurar um ponto — ou um arquivo `.json` — **cria automaticamente um novo ponto com os dados atuais** antes de substituir o estado. Assim é possível voltar atrás depois de uma importação ou de uma edição maior. Cada usuário vê apenas os seus próprios pontos; a conta de demonstração usa um sandbox separado.

### Sincronização entre usuários

Cada salvamento recebe uma **revisão** monotônica controlada pelo servidor. O navegador envia a revisão em que se baseou; se outra pessoa salvou nesse meio tempo, o servidor responde `409` com o estado atual em vez de apagar a alteração alheia. O cliente então faz um **merge de três vias** (base local, alterações locais e estado remoto): registros novos de ambos os lados são mantidos, campos diferentes do mesmo registro são combinados e apenas o conflito no mesmo campo é sinalizado ao usuário. Restaurações de backup e pontos continuam sendo substituições explícitas e não entram nesse conflito.

### Checklists de boas práticas

Os modelos prontos cobrem sanidade do rebanho, recebimento de insumos, regularidade ambiental, máquinas e manutenção e fechamento mensal. Também é possível criar um checklist personalizado. Cada item pode ser marcado como feito e o cartão mostra o progresso em porcentagem. São lembretes operacionais adaptáveis à rotina da propriedade, não exigências legais.

## Acesso controlado — perfis e trilha de auditoria

No modo servidor, o primeiro acesso cria o administrador. Em **Usuários e permissões** (#/usuarios) ele cadastra contas, define o perfil e pode desativar ou excluir usuários. A última conta de administrador ativo não pode ser desativada, rebaixada nem excluída; desativar uma conta encerra as sessões abertas dela.

| Perfil | Permissões |
| --- | --- |
| **Administrador** | Acesso completo: dados, usuários, segurança, backups e auditoria. |
| **Gestor** | Dados, backups, pontos de restauração, auditoria e configuração da SEFAZ. Não cria usuários. |
| **Operador** | Lançamentos e consulta de backups. |
| **Contador** | Dados, relatórios, backups e auditoria. |
| **Leitura** | Somente consulta; não salva dados nem cria pontos de restauração. |
| **Demonstração** | Sandbox isolado: altera apenas os dados de exemplo, sem tocar no banco real. |

Qualquer conta com perfil **Demonstração** usa o sandbox isolado — inclusive contas criadas localmente em **Usuários e permissões**, não apenas o login social de exemplo. Trocar o perfil para outro papel volta a usar os dados reais; trocar para Demonstração passa a usar o sandbox.

O front esconde botões e links não permitidos, mas **a autoridade é o SQLite**: cada rota da API confere o perfil novamente e responde `403` quando a ação não é permitida. A conta de demonstração OAuth nunca ganha o perfil de administrador, mesmo em instalações antigas.

A aba **Trilha de auditoria** (#/auditoria) registra login, criação/edição/exclusão de usuários, troca de senha, credenciais sociais, configuração da SEFAZ, restaurações e cada salvamento de dados. No salvamento, o servidor compara o estado anterior com o novo e grava apenas os campos que mudaram (`added`, `updated`, `removed`), ignorando `createdAt`/`updatedAt`. Cada linha mostra usuário, ação, área, resumo, data e — quando há mudança de dados — um detalhe com **Campo / Antes / Depois**. O filtro aceita texto, ação e área; **Baixar CSV** usa os mesmos registros exibidos. Os registros da conta demo são marcados como tal e não revelam segredos (senhas e credenciais nunca entram no diff).

## Cálculos

- **Lavoura:** receita = hectares × produtividade (sacas/ha) × preço da saca. Custo = sementes + agrotóxicos + outros. Lucro = receita − custo.
- **Safras:** safras em andamento vêm dos talhões agrupados pelo campo "safra". Safras fechadas usam os totais registrados manualmente e **não** entram no resultado atual.
- **Pecuária:** arrobas = quantidade × (peso vivo × rendimento ÷ 100) ÷ 15. Receita = arrobas × preço da arroba.
- **Combustível:** litros × preço do litro entram automaticamente em Despesas → Combustível.
- **Manutenção:** a preventiva vence em `mínimo(última conclusão + intervalo de dias, horímetro da conclusão + intervalo de horas)`; o custo por hora é `custo das OS concluídas nos últimos 12 meses ÷ horas apuradas no período` (leituras de horímetro de abastecimentos e OS). Peças + mão de obra entram em Despesas → Manutenção.
- **Boletos:** controle separado de contas a pagar; **não** entram no resultado, evitando duplicidade. No fluxo de caixa entram como saída: pagos na data do pagamento, abertos no vencimento.
- **Fluxo de caixa:** saldo acumulado = saldo inicial + entradas realizadas e previstas − saídas realizadas e previstas, dentro do horizonte escolhido. A menor soma desses saldos define a data crítica e o alerta de ruptura.

## Backup e segurança

Em **Configurações da fazenda**:

- **Baixar backup** / **Restaurar backup**: arquivo `.json` com todos os cadastros;
- **Limpar tudo** e, **somente para o administrador no modo servidor**, **Restaurar exemplo** (carrega a Fazenda Santa Luzia com os números ilustrativos);
- **Localizar cidade** / **Usar localização atual**: coordenadas para o clima;
- **Trocar senha** e **Sair** (quando no modo servidor); administradores também encontram atalhos para **Usuários** e **Auditoria**.

No modo servidor, a aba **Relatórios** acrescenta **Salvar ponto** e a lista de pontos de restauração (máximo de 12 por usuário/demo). A API expõe `GET /api/backup` (envelope `.json`), `POST /api/backup/restore` (arquivo), `GET/POST /api/backup/snapshots`, `POST /api/backup/snapshots/:id/restore` e `DELETE /api/backup/snapshots/:id`. Todas exigem login e, nas escritas, a mesma origem (proteção CSRF). O envelope inclui versão `2`, com contratos, checklists, insumos, movimentações de estoque, manutenções e os campos ambientais.

O banco fica no computador, sem nuvem. A pasta `data/` é criada com permissão `0700` e o banco (`agrocaixa.db` e arquivos WAL/SHM) com `0600`; o servidor corrige essas permissões a cada inicialização, inclusive em instalações antigas. As senhas são armazenadas como hash `scrypt` com salt aleatório; o token de sessão vai em cookie `HttpOnly`, `SameSite=Strict`. O servidor escuta apenas em `127.0.0.1` por padrão. Antes de expor o servidor em rede, coloque-o atrás de HTTPS e de um proxy com controle de acesso.

Atrás de Caddy/nginx na mesma máquina, o socket parece `127.0.0.1` mesmo para visitantes remotos. Por isso `isLoopback()` também consulta `X-Forwarded-For` (usando o **último** IP da lista, que é o visto pelo proxy) antes de liberar atalhos locais como login demo e configuração de credenciais OAuth. Sem esse cuidado, qualquer pessoa na internet poderia usar essas rotas.

## Publicando na internet

A indicação é uma VPS pequena com Node 24, Caddy para HTTPS, systemd para manter o processo no ar e backup automático. A pasta [`deploy/`](deploy/) contém modelos prontos: `Caddyfile`, `agrocaixa.service`, `setup-server.sh` e instruções. O Node permanece em `127.0.0.1:3000`; o Caddy cuida de 443 e do certificado. Use uma única instância: SQLite e sessões não foram feitos para múltiplos processos concorrentes sem armazenamento compartilhado.

## Estrutura do projeto

```
agrocaixa/
├── index.html              # estrutura, ícones e navegação
├── server.js               # SQLite, login, API e integrações externas
├── sefaz.js                # Web Services SEFAZ: mTLS, SOAP, endpoints e parser XML
├── package.json            # scripts npm start / reset
├── deploy/                 # Caddy, systemd e script de VPS
├── css/styles.css          # estilos e responsividade
├── data/                   # banco SQLite (0700) e chaves/certificados (0600)
└── js/
    ├── utils.js            # formatação, datas e ícones
    ├── api.js              # cliente da API local e fila de sincronização
    ├── store.js            # estado, cálculos e persistência
    ├── components.js       # modais, campos, cards e gráficos
    ├── views-core.js       # filtros, busca e configurações
    ├── views-dashboard.js
    ├── views-integracoes.js# clima e cotações
    ├── views-nfce.js       # certificado, consulta e conciliação SEFAZ
    ├── views-gestao.js     # Fase 4: contratos, ambiental, checklists e relatórios
    ├── views-lavoura.js
    ├── views-safras.js
    ├── views-rebanho.js
    ├── views-maquinas.js   # frota, abastecimentos e intervalos da preventiva
    ├── views-manutencao.js # OS, plano preventivo e indicadores de custo
    ├── views-financeiro.js # despesas, boletos e fluxo de caixa
    ├── views-estoque.js    # insumos, saldo e movimentações
    ├── views-admin.js      # usuários, perfis e auditoria
    ├── auth.js             # login, primeiro acesso e permissões no cliente
    ├── app.js              # rotas, navegação e ações
    └── boot.js             # escolhe modo servidor ou local
```
