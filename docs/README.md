# Documentação do Ketris

Comece pelo [README do repositório](../README.md) para preparar o ambiente local. Este índice reúne as referências de produto, arquitetura e operação mantidas no projeto.

| Documento                                                | Conteúdo                                                |
| -------------------------------------------------------- | ------------------------------------------------------- |
| [Stack](stack.md)                                        | Tecnologias e decisões técnicas                         |
| [Design system](design-system.md)                        | Identidade visual, tokens e componentes                 |
| [Requisitos](requisitos.md)                              | Inventário de telas e funcionalidades                   |
| [Planejamento de produto](planejamento-produto.md)       | Módulos e dependências do produto                       |
| [Especificações](../specs/)                              | Requisitos e planos de implementação por funcionalidade |
| [Decisões de arquitetura](adr/)                          | Contexto e justificativas das decisões adotadas         |
| [Internacionalização](../I18N_NEXT_INTL_DECISION.md)     | Idiomas, traduções, rotas e SEO                         |
| [Chaves de query](frontend-query-keys.md)                | Fábricas de chaves e mapa de invalidação entre módulos  |
| [Nomenclatura](naming-glossary.md)                       | Identificadores e contratos em inglês                   |
| [Testes](testes.md)                                      | Onde fica cada teste, idioma, tamanho e helpers         |
| [Políticas de segurança](security-policies.md)           | Permissões, proteção de contas e dados                  |
| [Integridade do banco](database-integrity.md)            | Rascunho da F-69: migrations, CHECKs e seed             |
| [Resiliência do banco](database-resilience.md)           | Pool, rate limit e ensaio de carga local                |
| [Índices e buscas](database-search-indexes.md)           | Consultas, índices e ensaio da F-48                     |
| [Publicação em staging](staging-release.md)              | Pipeline, migrations, verificações e recuperação        |
| [Configuração dos consoles](staging-console-setup.md)    | Configuração de GitHub e Vercel para staging            |
| [Infraestrutura Terraform](../infra/terraform/README.md) | Recursos AWS e procedimentos de infraestrutura          |
| [Face Check](face-check.md)                              | Fluxo de verificação, acesso e retenção de evidências   |
| [Motor do Face Check](face-check-engine.md)              | Execução e configuração do serviço de análise           |
| [Contratos](contracts-operations.md)                     | Operação do módulo de contratos                         |
| [CRM](crm-operations.md)                                 | Operação de contatos, leads e oportunidades             |
| [Proprietários de imóveis](property-owner-contacts.md)   | Vínculo com contatos e separação do acesso à plataforma |
| [Agenda](agenda-team-events.md)                          | Eventos e permissões da equipe                          |
| [Manutenção](maintenance-workflow.md)                    | Fluxo de chamados, confirmação e contestação            |
| [Acesso do locatário](renter-maintenance-access.md)      | Acesso a chamados de manutenção                         |
| [Débitos técnicos](technical-debt/)                      | Pendências documentadas e dependências externas         |
| [Checkpoint do Figma](figma/checkpoint.md)               | Referência do trabalho de design                        |
| [Paleta magenta](figma/prompt-03-paleta-magenta.md)      | Prompt de design com a identidade visual vigente        |
| [Logo](figma/prompt-04-logo.md)                          | Aplicação da marca nas telas do Figma                   |

Documentos de planejamento e ADRs registram também o contexto da época em que foram escritos; consulte o código e os procedimentos operacionais para verificar o comportamento atual. Revisões antigas removidas continuam disponíveis no histórico do Git.
