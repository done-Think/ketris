import {
  agendaPropertyOptionsResponseSchema,
  listAgendaPropertiesQuerySchema,
} from './schemas/agenda-property.schema'
import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi'

import { errorResponseSchema } from '@server/shared/schemas/error-response.schema'

import {
  createAgendaEventRequestSchema,
  cancelAgendaEventRequestSchema,
  listAgendaEventsQuerySchema,
  recordAgendaEventOutcomeRequestSchema,
  rescheduleAgendaEventRequestSchema,
  updateAgendaEventRequestSchema,
} from './schemas/agenda-event-input.schema'
import {
  agendaEventIdParamsSchema,
  agendaEventReadResponseSchema,
  agendaEventResponseSchema,
  agendaEventsResponseSchema,
  agendaVisitReviewInvitationResponseSchema,
} from './schemas/agenda-event.schema'

export function registerAgendaOpenApi(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: 'get',
    path: '/agenda/properties',
    tags: ['Agenda'],
    summary: 'Busca imóveis autorizados para agendamento, com paginação',
    description:
      'Retorna apenas ID e rótulo. OWNER consulta imóveis do tenant; AGENT, os sob sua responsabilidade; PROPERTY_OWNER, os de sua propriedade; RENTER, os vinculados aos seus contratos ativos.',
    security: [{ bearerAuth: [] }],
    request: { query: listAgendaPropertiesQuerySchema },
    responses: {
      200: {
        description: 'Página de imóveis autorizados.',
        content: { 'application/json': { schema: agendaPropertyOptionsResponseSchema } },
      },
      400: {
        description: 'Parâmetros inválidos.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      401: {
        description: 'Autenticação necessária.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/agenda/events',
    tags: ['Agenda'],
    summary: 'Lista eventos de agenda visíveis ao usuário autenticado num período',
    description:
      'OWNER: retorna todos os eventos do tenant. AGENT: eventos coletivos e os direcionados ao próprio corretor. ' +
      'PROPERTY_OWNER: eventos não internos vinculados ao usuário ou aos seus imóveis. Eventos legados mantêm o compartilhamento anterior. ' +
      'O intervalo [start, end) deve cruzar o período informado. RENTER: retorna somente eventos não internos em ' +
      'que ele é o dono explícito ou participante vinculado, combinados com os filtros de período ' +
      'e responsibleId, na visão reduzida RenterAgendaEvent (sem notas, contato do participante, ' +
      'e-mails ou IDs internos).',
    security: [{ bearerAuth: [] }],
    request: { query: listAgendaEventsQuerySchema.innerType() },
    responses: {
      200: {
        description:
          'Lista de eventos no período (AgendaEvent para a equipe, RenterAgendaEvent para RENTER).',
        content: { 'application/json': { schema: agendaEventsResponseSchema } },
      },
      400: {
        description: 'Parâmetros de período inválidos.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/agenda/events',
    tags: ['Agenda'],
    summary: 'Cria um evento de agenda para o tenant autenticado',
    description:
      'responsibleId é opcional — quando omitido, o evento é atribuído a quem está autenticado. ' +
      'Informe propertyId (imóvel existente no tenant) ou propertyReference (referência livre). ' +
      'Eventos do tipo VISIT exigem duração mínima de 30 minutos e reservam o imóvel vinculado pelo ID durante todo o período, inclusive entre corretores diferentes. ' +
      'Fora de 08:00–18:00 (America/Sao_Paulo), o período inteiro exige outsideBusinessHoursConfirmed=true após confirmação do aviso. ' +
      'O responsável não pode ter outro ' +
      'evento (não cancelado) sobreposto ao horário informado. ownerEmail e participantEmails ' +
      '(opcionais) vinculam usuários com acesso de leitura: RENTER ativo (inclusive do tenant ' +
      'compartilhado de locatários) ou membro ativo do tenant do evento. Evento e vínculos são ' +
      'gravados atomicamente.',
    security: [{ bearerAuth: [] }],
    request: {
      body: { content: { 'application/json': { schema: createAgendaEventRequestSchema } } },
    },
    responses: {
      201: {
        description: 'Evento criado.',
        content: { 'application/json': { schema: agendaEventResponseSchema } },
      },
      400: {
        description:
          'Corpo da requisição inválido (inclui visita com menos de 30 minutos) ou e-mail que não ' +
          'pode ser vinculado (AGENDA_EVENT_USER_LINK_UNAVAILABLE — mesma resposta para qualquer ' +
          'motivo).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      403: {
        description:
          'Sem permissão para alterar este evento. O RENTER pode gerenciar os eventos que criou, conforme as regras de acesso.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'propertyId ou responsibleId informado não existe neste tenant.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      409: {
        description: 'O responsável já tem outro evento agendado nesse horário.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/agenda/events/{id}',
    tags: ['Agenda'],
    summary: 'Consulta um evento de agenda visível ao usuário autenticado',
    description:
      'ADMIN/OWNER/AGENT consultam eventos do próprio tenant. RENTER consulta somente eventos em ' +
      'que é dono explícito ou participante vinculado, na visão reduzida RenterAgendaEvent.',
    security: [{ bearerAuth: [] }],
    request: { params: agendaEventIdParamsSchema },
    responses: {
      200: {
        description: 'Evento encontrado.',
        content: { 'application/json': { schema: agendaEventReadResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description:
          'Evento inexistente, de outro tenant ou (para RENTER) sem vínculo com o usuário — a ' +
          'mesma resposta em todos os casos, para não permitir enumerar IDs.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'patch',
    path: '/agenda/events/{id}',
    tags: ['Agenda'],
    summary: 'Atualiza os dados e o horário de um evento de agenda',
    description:
      'Dados, destinatarios e periodo podem ser atualizados juntos. Para alterar o periodo, informe start e durationMinutes. Marcar kind=VISIT exige que ' +
      'o evento já tenha duração de pelo menos 30 minutos. ownerEmail: omitido mantém, null ' +
      'remove, e-mail troca o dono. participantEmails: omitido mantém, [] remove todos, lista ' +
      'substitui. Alterações e vínculos são gravados atomicamente.',
    security: [{ bearerAuth: [] }],
    request: {
      params: agendaEventIdParamsSchema,
      body: { content: { 'application/json': { schema: updateAgendaEventRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Evento atualizado.',
        content: { 'application/json': { schema: agendaEventResponseSchema } },
      },
      400: {
        description:
          'Corpo da requisição inválido (inclui VISIT com menos de 30 minutos) ou e-mail que não ' +
          'pode ser vinculado (AGENDA_EVENT_USER_LINK_UNAVAILABLE).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      403: {
        description:
          'Sem permissão para alterar este evento. O RENTER pode gerenciar os eventos que criou, conforme as regras de acesso.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'Evento ou propertyId não encontrado neste tenant.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      409: {
        description: 'O resultado do evento já foi registrado (AGENDA_EVENT_CLOSED).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/agenda/events/{id}/reschedule',
    tags: ['Agenda'],
    summary: 'Reagenda um evento (nova data/hora), marcando-o como CONFIRMED',
    description:
      'Sem durationMinutes, mantém a duração atual do evento. Se o evento for do tipo VISIT, a ' +
      'duração final não pode ficar abaixo de 30 minutos. Períodos fora de 08:00–18:00 exigem outsideBusinessHoursConfirmed=true. O novo horário não pode colidir com ' +
      'outro evento (não cancelado) do mesmo responsável.',
    security: [{ bearerAuth: [] }],
    request: {
      params: agendaEventIdParamsSchema,
      body: { content: { 'application/json': { schema: rescheduleAgendaEventRequestSchema } } },
    },
    responses: {
      200: {
        description: 'Evento reagendado.',
        content: { 'application/json': { schema: agendaEventResponseSchema } },
      },
      400: {
        description: 'Corpo da requisição inválido (inclui VISIT com menos de 30 minutos).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      403: {
        description:
          'Sem permissão para alterar este evento. O RENTER pode gerenciar os eventos que criou, conforme as regras de acesso.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'Evento não encontrado neste tenant.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      409: {
        description:
          'O responsável já tem outro evento agendado nesse horário, ou o resultado do evento já ' +
          'foi registrado (AGENDA_EVENT_CLOSED).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/agenda/events/{id}/cancel',
    tags: ['Agenda'],
    summary: 'Cancela um evento de agenda (soft — status vira CANCELLED)',
    security: [{ bearerAuth: [] }],
    request: {
      params: agendaEventIdParamsSchema,
      body: {
        required: true,
        content: { 'application/json': { schema: cancelAgendaEventRequestSchema } },
      },
    },
    responses: {
      400: {
        description: 'Informe um motivo de cancelamento válido.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      200: {
        description: 'Evento cancelado com motivo, autor e data registrados.',
        content: { 'application/json': { schema: agendaEventResponseSchema } },
      },
      403: {
        description:
          'Sem permissão para alterar este evento. O RENTER pode gerenciar os eventos que criou, conforme as regras de acesso.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'Evento não encontrado neste tenant.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      409: {
        description: 'O resultado do evento já foi registrado (AGENDA_EVENT_CLOSED).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'post',
    path: '/agenda/events/{id}/outcome',
    tags: ['Agenda'],
    summary: 'Registra o resultado de um evento: realizado ou cliente não compareceu',
    description:
      'Só a equipe da imobiliária (OWNER e AGENT) registra, com as mesmas regras de acesso da edição. ' +
      'Aceito a partir do início do evento e nunca em evento cancelado. Em visita realizada, ' +
      'visitInterest é obrigatório; nos demais casos é recusado. NO_SHOW não se aplica a evento ' +
      'interno. Depois do registro o evento fica fechado para edição, reagendamento e ' +
      'cancelamento; só o OWNER pode registrar de novo para corrigir. Status, autor, data e ' +
      'auditoria são gravados na mesma transação. Em visita (kind VISIT) não interna, COMPLETED ' +
      'cria o convite para o interessado avaliar o corretor e a imobiliária (e-mail, se houver ' +
      'participantEmail, e aviso no sino de quem já tem conta) e NO_SHOW cancela o convite e oculta ' +
      'as avaliações feitas por ele. Uma falha no convite não desfaz o resultado.',
    security: [{ bearerAuth: [] }],
    request: {
      params: agendaEventIdParamsSchema,
      body: {
        required: true,
        content: { 'application/json': { schema: recordAgendaEventOutcomeRequestSchema } },
      },
    },
    responses: {
      200: {
        description: 'Resultado registrado.',
        content: { 'application/json': { schema: agendaEventResponseSchema } },
      },
      400: {
        description:
          'Corpo inválido, interesse ausente em visita realizada (AGENDA_VISIT_INTEREST_REQUIRED), ' +
          'interesse fora de visita realizada (AGENDA_VISIT_INTEREST_NOT_ALLOWED) ou ausência em ' +
          'evento interno (AGENDA_NO_SHOW_INTERNAL_EVENT).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      403: {
        description: 'Sem permissão para registrar o resultado deste evento.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'Evento não encontrado neste tenant.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      409: {
        description:
          'Evento ainda não começou (AGENDA_OUTCOME_BEFORE_START), cancelado ' +
          '(AGENDA_OUTCOME_CANCELLED_EVENT), já com resultado para quem não é OWNER ' +
          '(AGENDA_EVENT_CLOSED) ou alterado por outra pessoa durante o registro (CONFLICT).',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })

  registry.registerPath({
    method: 'get',
    path: '/agenda/events/{id}/review-invitation',
    tags: ['Agenda'],
    summary: 'Mostra o convite de avaliação de uma visita realizada',
    description:
      'Só a equipe da imobiliária (OWNER e AGENT) que pode ler o evento. Devolve null em evento que ' +
      'não é visita, em visita interna e em visita sem convite (ainda não realizada, com mais de 30 ' +
      'dias, sem contato, com e-mail de alguém da equipe ou com o mesmo contato convidado para o ' +
      'mesmo corretor nos últimos 30 dias). O e-mail vem mascarado; o token monta o link que a ' +
      'equipe pode copiar ou mandar pelo WhatsApp. As notas dadas nunca aparecem aqui.',
    security: [{ bearerAuth: [] }],
    request: { params: agendaEventIdParamsSchema },
    responses: {
      200: {
        description: 'Convite da visita, ou null.',
        content: { 'application/json': { schema: agendaVisitReviewInvitationResponseSchema } },
      },
      401: {
        description: 'Access token ausente, inválido ou expirado.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      403: {
        description: 'Papel fora da equipe da imobiliária.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
      404: {
        description: 'Evento não encontrado ou fora do acesso de quem pede.',
        content: { 'application/json': { schema: errorResponseSchema } },
      },
    },
  })
}
