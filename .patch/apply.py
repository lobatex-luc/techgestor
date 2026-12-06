# Script de uso único: registra a versão 2.4.0 no CORRECOES.md.
# Roda no workflow patch-once.yml, que apaga este arquivo e o próprio workflow.
import pathlib
import sys

CAMINHO = pathlib.Path('CORRECOES.md')
texto = CAMINHO.read_text(encoding='utf-8')

entrada = """## Versão 2.4.0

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

"""

marcador = '# Correções aplicadas\n\n'
if texto.count(marcador) != 1:
    sys.exit('cabecalho nao encontrado exatamente uma vez')
if '## Versão 2.4.0' in texto:
    sys.exit('versao 2.4.0 ja registrada')

texto = texto.replace(marcador, marcador + entrada, 1)
CAMINHO.write_text(texto, encoding='utf-8')
print('CORRECOES.md atualizado')
