# TechGestor

App de gestão para técnico de informática autônomo: **clientes, horas trabalhadas,
estoque de peças, chamados de bancada, cofre de senhas e comprovantes mensais**.
Roda como página web (HTML/CSS/JavaScript puro, sem framework) e como APK Android
por uma casca WebView própria — sem Gradle, sem bibliotecas externas, **sem internet**.

## Funcionalidades

- **Chamados**: número, equipamento (marca, modelo, série), relato, diagnóstico,
  prazo, histórico de anotações, fotos e situação (aberto → orçamento → aprovado →
  aguardando peça → pronto → entregue, ou cancelado).
- **Orçamento** por chamado, com serviços e peças, validade e PDF para o cliente.
- **Horas**: cronômetro persistido (continua contando com o app fechado), lançamento
  manual, chegada/saída, tempo mínimo de cobrança geral e por cliente, retorno em
  garantia/cortesia sem cobrança.
- **Estoque**: entradas e saídas, saldo mínimo, preço de custo e de venda, estorno
  de movimentação e preço congelado por movimentação.
- **Comprovantes**: geração mensal, envio em PDF, recebimento parcial, estorno,
  cancelamento, vencimento e assinatura do cliente na tela.
- **Cofre de senhas**: PIN, PBKDF2 (600 mil iterações) + AES-GCM, bloqueio
  progressivo, biometria no Android 9+ (Keystore) e senha copiada que se apaga da
  área de transferência.
- **Relatórios**: produção, faturado, recebido, despesas, lucro, custo de peças,
  gráfico de 6 meses e exportação em CSV — com as despesas incluídas.
- **Extras**: agenda de visitas, despesas do mês e backup automático no aparelho.
- **Fotos do chamado** guardadas no IndexedDB (fora do JSON do banco), com até 6
  por chamado, reduzidas e comprimidas no próprio aparelho.

## Rodar no navegador

```bash
npm run serve      # abre em http://localhost:8080
```

O app funciona offline e guarda tudo no `localStorage`. Para abrir direto do arquivo,
`file://` também funciona, mas o melhor é servir por HTTP.

## Testes

```bash
npm test           # núcleo financeiro, chamados e armazenamento de fotos
npm run check      # node --check em todos os scripts
```

Os testes rodam sem navegador: `app.js` é avaliado num contexto `vm` com
`localStorage` falso, e o teste de fotos usa um IndexedDB em memória.

## Compilar o APK

O APK é montado **sem Gradle**, com `aapt2 + javac + d8 + apksigner`:

```bash
bash apk/build-apk.sh
```

O script lê a versão de `VERSION` (linha 1 = nome, linha 2 = `versionCode`), confere
se `techgestor/version.js` tem o mesmo número, compila, assina com o keystore de
release e **falha se o SHA-256 do certificado não bater** com `apk/fingerprint.txt`.

Publicar uma versão nova exige três passos, nesta ordem:

1. atualizar `VERSION` e `techgestor/version.js` com o mesmo número;
2. registrar as mudanças em `CORRECOES.md`;
3. mandar para a `main` — o workflow **Build APK** compila, roda os testes e anexa o
   APK assinado à release `v<versão>`.

O workflow precisa do secret `TECHGESTOR_KEYSTORE_PASSPHRASE` (decifra
`apk/keystore.enc`). Sem ele o build falha de propósito: uma release assinada com
outra chave não instala por cima da anterior.

## Estrutura

```
techgestor/          app web (carregado pelos assets do APK)
  app.js             estado, banco local, normalização e migrações
  app.telas.js       telas de início, clientes e horas
  app.chamados.js    chamados e orçamento
  app.faturas.js     comprovantes, pagamentos e Ajustes
  app.estoque.js     estoque
  app.cofre.js       cofre de senhas
  app.cripto.js      PBKDF2 + AES-GCM (cofre e backup)
  app.backup.js      cópias automáticas e exportação
  app.pdf.js         gerador de PDF próprio (sem bibliotecas)
  app.relatorios.js  relatórios e CSV
  app.acoes.js       render, navegação e despacho das ações
  app.extras.js      agenda, despesas e fotos
apk/                 casca Android (MainActivity, BackupStore, ShareProvider)
tests/               testes automatizados do núcleo
```

## Dados e privacidade

Tudo fica no aparelho: o manifest **não pede permissão de internet** e o
`index.html` tem CSP com `connect-src 'none'`. O cofre guarda as senhas cifradas
com o PIN do usuário. As **cópias automáticas** em `Download/TechGestor/backups` e
o backup exportado sem senha **não são cifrados** — use "Exportar backup protegido"
para levar dados de clientes para fora do aparelho em segurança. As fotos dos
chamados ficam no IndexedDB do app e **não entram no backup .json**.
