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
