# Contratos compartilhados

Regras e constantes puras que o cliente (`modules`) e o servidor (`server`) usam juntos: limites de validação, transições de status, categorias e janelas de data.

- Cada domínio tem a sua pasta (`crm/`, `financial/`, `maintenance/`, `reviews/`, `time/`, `platform/`, `images/`, `instagram/`).
- Os arquivos não importam `@server/`, Prisma nem nada que só exista no servidor. Quem depende deles é o servidor e o cliente, nunca o contrário.
- O cliente só importa regras do servidor por aqui. Ao precisar de uma regra nova nos dois lados, ela entra nesta pasta.
