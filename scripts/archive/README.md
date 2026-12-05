# Scripts arquivados

Ferramentas de uso único ou histórico, mantidas só como referência. Nenhuma roda no CI nem é
chamada por `npm run`. Execute-as a partir da raiz do repositório.

| Script | Para que serviu |
| --- | --- |
| `rename-to-english.mjs` | Codemod do renome de identificadores para inglês (execução única). |
| `rehearse-english-rename.mjs` | Ensaio sintético da migration de renome e da compensação, em databases descartáveis. A renomeação foi aplicada e validada em 29/10. |
| `rehearse-local-english-rename.mjs` | Ensaio com cópia do database local (Compose) da mesma migration. |
| `measure-staging-rate-limit.mjs` | Amostra anônima do `Server-Timing` do rate limit no staging. |

`scripts/english-rename-map.json` continua na pasta principal porque o `check:english-names` o usa.
