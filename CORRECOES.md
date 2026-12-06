# Correções aplicadas

## Versão 2.4.2

- **Assinatura do cliente no comprovante (opcional)**: cartão novo na tela do
  comprovante com o botão "Cliente assinou agora". Quem assina usa o dedo na
  tela (canvas com pointer events, sem biblioteca). Se o cliente não estiver
  presente, é só sair: o comprovante continua sem assinatura e nada muda.
- **Registro de assinatura**: junto com os traços, o app guarda `snapshot` (o
  retrato do que foi assinado: número, mês, cliente, serviços, peças, horas e
  valores) e um `code` de 8 dígitos calculado a partir dele. O código aparece na
  tela e no PDF, ao lado da data e hora da assinatura.
- **Alterou o serviço, a assinatura cai**: se valor, serviço, peça, cliente ou
  número mudarem depois da assinatura, o retrato não bate mais. A assinatura
  some da tela e do PDF e o comprovante avisa que é preciso assinar de novo —
  só uma nova assinatura volta a valer. Recebimento, vencimento e data de envio
  não invalidam: receber não altera o serviço assinado.
- **Assinatura no PDF**: quando vale, o comprovante impresso mostra o traço
  desenhado em vetor (sem imagem embutida, arquivo leve), a linha de assinatura
  e a legenda com nome, data/hora e código.
- **Arquivo novo `techgestor/app.assinatura.js`**: a captura, o registro e a
  checagem ficam fora dos arquivos existentes; `app.faturas.js` só acrescenta o
  cartão e `app.pdf.js` só desenha o bloco da assinatura.


## Versão 2.4.1

- **Backup automático diário**: a cópia deixou de sair a cada 6 horas de uso e
  passou a sair uma vez por dia — a primeira vez que o app é aberto no dia. A
  comparação é por data (`DB.settings.lastAutoBackup` contra o dia de hoje), e
  continuam guardadas as 5 cópias mais recentes.
- **Cópia fora da pasta do app em qualquer Android**: no Android 7–9 o backup
  caía numa pasta privada do app, apagada na desinstalação. Agora ele vai para
  `Download/TechGestor/backups` também nesses aparelhos, pedindo a permissão de
  armazenamento uma única vez (`WRITE_EXTERNAL_STORAGE` e
  `READ_EXTERNAL_STORAGE` com `maxSdkVersion="28"`, então o Android 10+ nem vê a
  permissão). Se o usuário recusar, a gravação volta para a pasta do app e a tela
  de Ajustes avisa que aquela cópia some na desinstalação.
- **Aviso de onde a cópia fica**: Ajustes → Backup automático mostra se a pasta é
  do celular (sobrevive à desinstalação) ou do app, e lembra que, depois de
  reinstalar, as cópias antigas são recuperadas em "Importar backup".
- **Ponte Android do backup**: `save()` e `list()` passaram a devolver
  `durable` (se a cópia está fora da área privada do app); a ponte ganhou
  `storageState()` e `askStorage()`, com `onRequestPermissionsResult`
  respondendo ao JavaScript por `window.techGestorStorageResult`.

## Versão 2.4.0

- **Despesas do mês**: nova tela em Início → Despesas (e em Relatórios →
  Gerenciar) para lançar combustível, peças, ferramentas, internet, impostos e
  outras saídas, com descrição, valor, categoria, dia e observação. Cada mês
  mostra o total gasto, o recebido e o lucro (recebido − despesas). As despesas
  não entram no comprovante do cliente; ficam em `DB.settings.expenses`.
- **Agenda de visitas**: compromissos com dia, hora, cliente (opcional), assunto
  e observação. O cartão "Agenda de hoje" aparece no Início com o que está
  marcado (ou o próximo compromisso), e a tela Agenda agrupa por dia, com
  marcar como feito, editar e excluir. Fica em `DB.settings.agenda`.
- **Fotos no chamado**: até 6 fotos por chamado, para registrar o estado do
  equipamento, a etiqueta de série e o defeito. A imagem é reduzida para 1280 px
  e comprimida em JPEG no próprio aparelho antes de ser guardada, com teto de
  espaço (recusa com aviso em vez de estourar o armazenamento); toque para ver
  grande e o X para excluir. Fica em `DB.settings.photos` e entra no backup.
- **Seletor de imagem no APK**: `onShowFileChooser` passou a usar o `accept` do
  `<input type="file">` — pedido de imagem abre o seletor de imagens; o backup
  continua abrindo só arquivos de dados (`apk/.../MainActivity.java`).
- **Arquivo novo `techgestor/app.extras.js`**: as três funções ficam fora dos
  arquivos existentes; o arquivo registra as telas novas, acrescenta um cartão
  em Início, no chamado (antes do Histórico) e em Relatórios (antes do CSV), e
  trata só ações com prefixo `x-`. Se um marcador do HTML deixar de existir, a
  tela original é devolvida intacta, sem quebrar nada.
- **Testes**: as telas novas foram exercitadas no navegador (lançar, editar e
  excluir despesas e compromissos, foto grande e exclusão de foto) e os 16
  testes automatizados continuam passando.

## Versão 2.3.5

- **Ícones da barra realmente maiores**: a versão anterior aumentava a caixa do
  ícone, mas o espaçamento interno era descontado dela, então o desenho ficava
  com ~11 px. Agora o desenho tem 28 px de verdade (26 px em telas até 374 px e
  24 px abaixo de 340 px) — mais que o dobro do tamanho percebido antes.
- **Altura da barra e dos atalhos ajustadas**: a barra cresceu para caber os
  ícones maiores (`--nav-h` passou de 78 para 86 px), e o botão flutuante e o
  espaço no fim das telas acompanham, sem nada ficar escondido atrás dela.

## Versão 2.3.4

- **Ícones maiores na barra inferior**: os ícones voltaram a ficar maiores
  (25 px, contra 22 px) e os nomes cresceram um pouco, sem quebrar a linha.
- **Nada cortado em telas estreitas**: até 374 px de largura o espaço entre as
  abas diminui (o ícone não); abaixo de 340 px só o nome fica um pouco menor,
  para "Chamados" não terminar em "Chamado…".

## Versão 2.3.3

- **Barra inferior em uma linha só**: as seis abas (Início, Chamados, Clientes,
  Estoque, Senhas e Faturas) agora cabem lado a lado. Antes a última caía para
  uma segunda linha e a barra ficava alta e desalinhada.
- **Aba ativa bem marcada**: o ícone da aba atual fica dentro de um bloco
  destacado com contorno suave, o nome fica em negrito e a cor de destaque
  ganhou mais contraste no tema escuro.
- **Barra com fundo translúcido e leve desfoque**, sombra mais suave e respeito
  à área segura do aparelho (entalhe e barra de gestos).
- **Telas estreitas**: abaixo de 360 px os ícones e os nomes diminuem para nada
  ser cortado; nomes longos terminam em reticências em vez de estourar a linha.
- **Rótulos que não quebram**: cada aba tem largura igual e o texto fica em uma
  linha só, mantendo os seis atalhos sempre visíveis.

## Versão 2.3.2

- **Gráfico nos relatórios**: os relatórios agora mostram um gráfico de barras dos últimos 6 meses (produzido, faturado e recebido).
- **Tema automático**: além de Claro e Escuro, o app pode seguir o tema do sistema (opção Auto), atualizando ao mudar a preferência do aparelho.
- **Backup sem senha**: ao exportar um backup sem senha, o app pede confirmação, evitando arquivo legível por engano.

## Versão 2.3.1

- **Comprovantes na ficha do cliente**: a ficha agora lista os últimos
  comprovantes do cliente (mês, número, situação e saldo), com atalho para
  abrir o documento e para ver o histórico completo já filtrado em Faturas.
- **Filtro Prontos nos chamados**: além de Abertos, Fechados e Todos, a lista
  ganhou a aba Prontos, para ver de uma vez o que está esperando retirada.
- **Prazo vencido na lista de chamados**: o cartão do chamado mostra o aviso de
  prazo vencido, sem precisar abrir a ficha.
- **Relatórios comparam com o mês anterior**: o relatório mostra a variação de
  produzido, faturado e recebido em relação ao mês anterior.
- **Vencimento no lugar certo do comprovante**: a data de vencimento passou a
  ficar dentro do bloco de referência do documento, em vez de solta ao lado.

## Versão 2.3.0

- **Chamados de verdade**: cada chamado tem número, cliente, equipamento
  (marca, modelo, série), relato, diagnóstico, prazo, histórico de anotações e
  situação (aberto, orçamento, aprovado, aguardando peça, pronto, entregue ou
  cancelado). O número que antes era só texto no atendimento vira um chamado
  entregue na migração, sem perder o histórico.
- **Orçamento**: monte serviços e peças, com quantidade, valor e validade,
  aprove ou recuse e gere o PDF para enviar ao cliente. O total do orçamento
  não vira cobrança sozinho.
- **Peças no chamado**: usar uma peça dá baixa no estoque e entra no
  comprovante do cliente; devolver a peça cria uma entrada de estorno e ela
  deixa de ser cobrada, mantendo o histórico.
- **Vencimento**: prazo padrão configurável, vencimento em cada comprovante
  (editável), aviso de atraso no Início, na lista de Faturas e no PDF.
- **Relatórios**: produção do mês (faturado + sem comprovante), recebido,
  peças vendidas, custo das peças, margem, horas e chamados, com exportação
  em CSV para planilha.
- **Backup cifrado**: o arquivo exportado pode ser protegido com uma senha
  (PBKDF2 + AES-GCM). A importação detecta o arquivo cifrado e pede a senha;
  sem ela não há como restaurar.
- **Biometria no cofre** (Android 9+): a chave do cofre fica guardada pelo
  Keystore do aparelho e o desbloqueio passa pelo BiometricPrompt nativo. O
  PIN continua valendo como reserva; sem biometria o app não muda.
- **Testes**: além do núcleo financeiro, chamados, orçamento, vencimento,
  relatório e backup cifrado têm testes automatizados no CI.

## Versão 2.2.0

- **Pagamentos parciais e saldo**: cada comprovante guarda data, forma, valor
  e observação de cada recebimento. O painel mostra faturado, recebido e a
  receber; comprovantes antigos já pagos ganham o registro automaticamente.
- **Comprovante complementar**: atendimentos e peças lançados depois de um
  comprovante pago geram outro documento, em vez de ficarem sem cobrança.
- **Atendimentos quitados bloqueados**: itens de comprovante com pagamento não
  podem ser editados nem excluídos; é preciso estornar o pagamento antes.
- **Cancelamento e estorno** substituem a exclusão de comprovantes pagos,
  preservando data, motivo e histórico.
- **Arquivar clientes** preserva atendimentos, comprovantes, pagamentos e
  estoque. A exclusão definitiva só é permitida para cliente sem histórico.
- **Tempo mínimo de cobrança** geral e por cliente: 20 min trabalhados com
  mínimo de 30 viram 30 cobrados, mantendo os 20 registrados.
- **Retorno gratuito** (garantia, cortesia ou gratuito) com tempo cobrado zero.
- **Horários**: saída antes da chegada pede confirmação de dia seguinte;
  divergência entre relógio e tempo trabalhado pede confirmação; acima de 16 h
  também pede confirmação.
- **Cronômetro**: botão Cancelar com confirmação, bloqueio ao iniciar outro
  cliente com tempo em andamento e relógio monotônico do Android.
- **Estoque**: saldo inicial vira movimentação de abertura, histórico completo,
  estorno de movimentação, arquivamento de itens e preço congelado por
  movimentação.
- **Backup**: validação da estrutura antes de restaurar, cronômetro incluído,
  recusa de arquivo de versão mais nova e tela de recuperação quando a base
  está ilegível — sem substituir o arquivo original.
- **Cofre**: sem senha em texto puro, recifragem atômica do PIN, erro de
  descriptografia visível, espaços das senhas preservados e cópia apagada da
  área de transferência em 30 segundos.
- **"Apagar todos os dados"** limpa cópias automáticas, pré-importação e
  cronômetro.
- Testes do núcleo financeiro rodam no CI antes de gerar o APK.

## Versão 2.1.1

- **Confirmações em telas protegidas não travam mais.** Em Ajustes e no cofre
  o diálogo usava a janela antes de ela existir e estourava um erro: excluir
  cópia, restaurar backup, apagar todos os dados e excluir credencial ficavam
  sem resposta. Agora o diálogo abre normalmente.
- **Botão Voltar do Android** volta uma tela dentro do app (inclusive fecha
  formulários) antes de sair.
- **Numeração de comprovante sem repetição**: se o número digitado já existe,
  o app usa o próximo livre.
- **Teclado do cofre volta sozinho** quando o bloqueio por tentativas erradas
  termina.
- **"Apagar todos os dados" remove também as cópias automáticas** do aparelho e
  a cópia usada para desfazer a última importação.
- O lembrete de faturamento não manda mais "gerar" comprovantes já existentes;
  ele indica abrir e enviar os já gerados.
- O destinatário do e-mail vai sem codificação no `mailto:` (o `@` deixa de
  virar `%40`).

## Versão 2.1.0

- Cada visita pode registrar chegada, saída e minutos trabalhados. O tempo
  cobrado pode ser ajustado separadamente para aplicar o mínimo combinado.
- Em **Horas e serviços**, **Editar** altera a visita selecionada. **Duplicar
  para retorno** abre uma nova visita do mesmo cliente com o chamado e a
  descrição preenchidos. O retorno guarda seu vínculo com a visita original.
- Android permite capturas nas telas de atendimento. O cofre e as telas de
  configuração do PIN continuam protegidos.

## Versão 2.0.9

- Excluir uma peça do estoque preserva as saídas já registradas e seus
  valores nas cobranças dos clientes.
- Abrir o compartilhamento deixa o comprovante pendente. Depois de enviar,
  use **Marcar como enviado** no TechGestor para registrar o envio.
- Comprovantes pagos mantêm o número, os valores e os dados do documento
  mesmo após editar o cliente ou os dados de pagamento. Comprovantes
  antigos que não guardavam esses campos passam a preservá-los a partir
  dos dados disponíveis na atualização.
- Cada lançamento é arredondado para centavos antes de entrar no total
  da cobrança, para que o total corresponda às linhas exibidas.
- A restauração de backup preserva os dados em uso quando o aparelho
  não consegue gravar a cópia de segurança ou os dados restaurados.
  Desfazer a importação só consome a cópia anterior depois de salvar.

## Versão 2.0.8

- O Android exibe a confirmação ao excluir clientes e em outras ações que
  pedem confirmação. Se o cadastro não puder ser gravado, a exclusão do
  cliente é cancelada e o app exibe o erro.
- A importação manual de backup abre o seletor de arquivos do Android.
- A edição aceita valores produzidos pelo cronômetro, como 0,33 h. Uma
  tentativa de lançamento cedo demais mantém a contagem, e mudanças na
  descrição e no número do chamado ficam salvas.

## Versão 2.0.7

- **Editar lançamentos de horas.** Toque no lápis ao lado de um lançamento
  para abrir a edição e mudar data, tempo, descrição e chamado. Serve para
  fechar um tempo curto no mínimo combinado (ex.: trabalhou 20 min, o mínimo é
  30 min → 0,5 h) e para corrigir um lançamento feito errado. O valor/hora
  gravado no lançamento é mantido.
- **Número do chamado em cada visita.** Cada lançamento aceita um chamado
  opcional, digitado no lançamento manual ou no cartão do cronômetro. Em
  retorno ou segunda ida, use o mesmo chamado da primeira visita: cada visita
  fica com o seu próprio tempo e o comprovante mostra o chamado na linha do
  serviço (tela, texto e PDF).
- O chamado também vai no comprovante já salvo (nova cobrança o inclui; os
  comprovantes pagos continuam fechados) e nos backups, que normalizam o campo.

## Versão 2.0.6

- **Backup automático na memória do celular.** O app grava sozinho uma cópia
  dos dados a cada 6 horas de uso (e ao abrir, se estiver na hora), guardando as
  cinco mais recentes. No Android 10+ as cópias ficam visíveis em
  `Download/TechGestor/backups`; no Android 7–9, na pasta de documentos do app.
  `apk/src/com/techgestor/app/BackupStore.java` cuida dos arquivos e
  `techgestor/app.backup.js` decide quando copiar; a ponte é `window.AndroidBackup`.
- **Restaurar e excluir cópias dentro do app.** Ajustes → Backup automático
  lista as cópias do aparelho com data e tamanho, permite salvar uma agora,
  restaurar (com a mesma proteção de desfazer da importação) e apagar.
- **Nomes de arquivo saneados.** A ponte só aceita letras, números, ponto,
  hífen e sublinhado, sempre com o prefixo `techgestor-auto-` e `.json`; um nome
  com `../` não escapa da pasta de backups.
- O backup manual (exportar/importar `.json`) continua igual.

## Versão 2.0.5

- **Assinatura fixa.** O APK passou a ser assinado sempre com o mesmo keystore
  de release, guardado cifrado em `apk/keystore.enc`. A 2.0.5 ainda precisa de
  uma desinstalação da 2.0.4 (a chave mudou), mas da 2.0.5 em diante as
  atualizações instalam por cima normalmente.
- **Build recusa chave trocada.** Depois de assinar, o build compara o SHA-256
  do certificado com `apk/fingerprint.txt` e apaga o APK se não bater; o
  workflow também falha quando o secret do keystore está vazio.

## Versão 2.0.4

- **Versão única.** `techgestor/version.js` é a fonte da versão exibida e a
  `VERSION` continua sendo a do pacote; `apk/build-apk.sh` e o workflow falham se
  os dois números divergirem, em vez de publicar um APK com número errado.
- **Compartilhamento no Android 7–9.** `ShareProvider` (ContentProvider próprio,
  sem AndroidX, porque o build não usa Gradle) serve o PDF e o backup a partir do
  cache. Antes, `MediaStore.Downloads` só existia a partir do Android 10 e o
  arquivo não saía do app — mas a ponte dizia "ok" mesmo assim. Agora ela devolve
  `"ok"` só com arquivo real e `"text"` quando só o texto vai seguir, e o app
  avisa nesse caso. O backup no APK também deixou de depender de `crypto.subtle`.
- **Cofre com bloqueio progressivo.** Cinco PINs errados seguidos bloqueiam o
  teclado por 60 s, dobrando a cada erro extra (até 16 min); o contador fica
  salvo, então fechar o app não zera a espera.
- **Auto-bloqueio do cofre.** A chave sai da memória ao sair do app
  (`visibilitychange`) e após 3 minutos sem uso. `FLAG_SECURE` impede captura de
  tela e miniatura no seletor de apps recentes.
- **Comprovante pago é imutável.** `buildInvoice` não reescreve documento com
  status "pago", e a prévia/histórico exibem o instantâneo gravado
  (`invoiceSnapshot`) em vez de recalcular com lançamentos posteriores.
- **Importação de backup validada.** Só aceita arquivo do TechGestor (marcador
  `app` + estrutura mínima), guarda uma cópia dos dados anteriores e oferece
  "Desfazer última importação" em Ajustes → Backup.
- **Cronômetro nunca negativo** quando o relógio do aparelho volta.
- **Acessibilidade.** Campos de senha, busca, filtros e seletores de dia ganharam
  rótulo/`aria-label`; os pontos do PIN são anunciados como status.
- **Capturas de tela bloqueadas.** `FLAG_SECURE` impede print e miniatura no
  seletor de apps recentes, porque a lista de senhas fica na tela.
- Release `v2.0.4` publicada com o APK gerado pelo workflow.

### Assinatura fixa (resolvido)

A 2.0.4 saiu assinada por um keystore de debug gerado no CI, então não instalava
por cima da 2.0.3. Agora existe **um keystore de release permanente**, e o build
não gera mais chave nova:

- `apk/keystore.enc` é o keystore cifrado (AES-256-CBC + PBKDF2, 200 mil
  iterações) versionado no repositório. Sem a senha ele não serve para nada.
- O secret `TECHGESTOR_KEYSTORE_PASSPHRASE` decifra o arquivo e é também a senha
  do keystore e da chave (alias `techgestor`).
- `apk/fingerprint.txt` guarda o SHA-256 do certificado
  (`F2:6A:43:08:…:18:85`). Depois de assinar, `build-apk.sh` compara o
  fingerprint do APK com esse arquivo e **apaga o APK e falha** se não bater.
- O workflow falha antes de compilar quando o secret está vazio ou quando
  `apk/keystore.enc` não existe — nunca mais uma release "só instala em aparelho
  limpo".

Cópia de segurança (fora do git): `apk/techgestor-release.jks` e
`apk/LEIA-KEYSTORE.txt` com a senha. Guarde os dois: sem eles não dá para assinar
uma atualização, e o secret não pode ser lido de volta depois de gravado.

A chave é nova, então a primeira versão publicada com ela ainda exige uma
**desinstalação** do 2.0.4. Da versão seguinte em diante, atualiza por cima.

## Versão anterior (commit 694fb71, sobre 3460135)

Branch `correcoes`, sobre o commit `3460135`. Nenhuma alteração de layout ou de
fluxo de telas; o objetivo foi corrigir os defeitos encontrados na revisão.

## Segurança

- **Cofre cifrado.** O PIN não é mais guardado. `app.cripto.js` deriva uma chave
  com PBKDF2-SHA256 (150 mil iterações, salt de 16 bytes) e cifra cada senha com
  AES-GCM. O banco guarda só `salt`, o verificador e os blocos cifrados; as senhas
  em claro existem apenas em memória, enquanto o cofre está aberto.
  Cofres antigos (PIN + senhas em texto puro) são migrados no primeiro desbloqueio.
- **Biometria falsa removida.** O botão da digital abria o cofre sem verificar
  nada; saiu da tela e do controlador.
- **Trocar o PIN recifra tudo** com chave e salt novos. Só é possível com o cofre
  desbloqueado.
- `android:allowBackup="false"` e `fullBackupContent="false"`: os dados (e o
  cofre) deixam de ir para o backup do Google.
- Permissão `INTERNET` removida: o app só carrega assets locais.
- CSP no `index.html` (`script-src 'self'`, `connect-src 'none'`, sem `object`).
- URLs de credencial passam por `safeUrl()` (só `http`/`https`) antes de virar link;
  a casca Android só abre `http`, `https`, `mailto`, `tel`, `sms` e `geo`.
- `shouldInterceptRequest` devolve 404 explícito e rejeita `..` no caminho.
- Campo de senha virou `type="password"` (antes aparecia em texto puro ao editar).
- Gerador de senha usa amostragem sem viés de módulo.

## Correção de dinheiro

- **Valor/hora congelado por lançamento.** `entries` gravam `rate`; reajustar o
  cliente não reescreve meses anteriores. `invoiceData()` é a fonte única (antes
  `buildInvoice` e `invoiceData` eram duplicatas) e o comprovante mostra o valor
  da hora só quando ele é uniforme no mês.
- **Preço de peça congelado.** Cada saída grava `itemName` e `salePrice`; excluir
  ou reprecificar o item não altera comprovantes antigos.
- Editar um item não permite mais mudar a quantidade: estoque só muda por
  entrada/saída, preservando o histórico.

## Bugs

- **Fim da recursão infinita no envio.** `openMail` era reatribuído para
  `sendReceiptWithPdf`, que chamava `openMail` de novo no fallback. Agora o
  fallback chama `openMailto`.
- **Checkbox "enviar cópia" removido**: o `cc` nunca era aplicado no caminho real
  (PDF + compartilhamento), então a opção não fazia nada.
- **Cronômetro persistido** em `localStorage`: fechar o app não perde mais o tempo
  medido; o contador continua de onde parou.
- `normalize()` valida todos os registros (datas, números, arrays, tipos), então
  um dado antigo incompleto não quebra mais `date.slice()`.
- Quando o `localStorage` está cheio, o app mostra um aviso fixo em todas as telas
  em vez de fingir que salvou.
- `pdfWrap` quebra palavras maiores que a linha (URL longa não vaza da página).

## Backup

- **Exportar backup (.json)** e **Importar backup** em Ajustes. No APK o arquivo
  sai pelo compartilhamento (ponte `AndroidShare.shareFile`), no navegador é
  baixado. Senhas seguem cifradas no arquivo.

## Build e release

- `VERSION` como fonte única de nome e `versionCode`; `build-apk.sh` e o workflow
  leem dele (antes o número estava repetido em três lugares).
- Assinatura por keystore de release via secrets (`TECHGESTOR_KEYSTORE_B64` etc.).
  Sem eles o script avisa que está assinando com debug — causa de "app não
  instalado" ao atualizar.
- CI roda `node --check` em todos os scripts antes de compilar.

## Acessibilidade / UX

- `aria-current` no item ativo da barra inferior.
- Foco vai para o título ao trocar de tela (leitores de tela anunciam a troca).
- Textos que prometiam e-mail agora falam em compartilhamento/PDF, que é o que
  acontece de fato.
- Versão exibida vem de `APP_VERSION` (antes dizia "2.0" com release 2.0.3).
- Campo "Valor/hora" somente leitura e inútil no formulário de horas removido.

## O que ficou de fora

- Biometria real (BiometricPrompt + Keystore) — exige mudança maior na casca.
- Exportar/imprimir o comprovante como imagem, relatórios mensais, status
  "vencido"/pagamento parcial.
- Testes automatizados e lint (só `node --check` no CI).
- Cifragem em aparelhos sem `crypto.subtle`: o app avisa e mantém o modo antigo.
