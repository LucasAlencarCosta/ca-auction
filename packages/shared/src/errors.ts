/** Catálogo de motivos de recusa (seção 7 da especificação). O código é o contrato; a mensagem é pt-BR pronta para exibir. */
export const ERRORS = {
  LANCE_LOTE_NAO_INICIADO: { status: 409, message: 'Este lote ainda não começou.' },
  LANCE_LOTE_ENCERRADO: { status: 409, message: 'Este lote já foi encerrado.' },
  LANCE_LOTE_CANCELADO: { status: 409, message: 'Este lote foi cancelado.' },
  LANCE_JA_ESTA_GANHANDO: { status: 409, message: 'Você já está ganhando este lote.' },
  LANCE_ABAIXO_DO_MINIMO: { status: 409, message: 'Seu lance está abaixo do mínimo aceito.' },
  LANCE_SALDO_INSUFICIENTE: { status: 409, message: 'Saldo disponível insuficiente para este lance.' },
  LANCE_LEILOEIRO_NAO_PERMITIDO: { status: 403, message: 'Leiloeiros não podem dar lances.' },
  LANCE_VALOR_INVALIDO: { status: 400, message: 'Informe um valor válido, com até duas casas decimais.' },
  AUTENTICACAO_NECESSARIA: { status: 401, message: 'Entre na sua conta para continuar.' },
  PAPEL_NAO_PERMITIDO: { status: 403, message: 'Seu perfil não tem acesso a esta ação.' },
  LOTE_NAO_ENCONTRADO: { status: 404, message: 'Lote não encontrado.' },
  EMAIL_JA_CADASTRADO: { status: 409, message: 'Já existe uma conta com este e-mail.' },
  CREDENCIAIS_INVALIDAS: { status: 401, message: 'E-mail ou senha incorretos.' },
  DADOS_INVALIDOS: { status: 400, message: 'Corrija os campos indicados.' },
  DEPOSITO_VALOR_INVALIDO: { status: 400, message: 'Informe um valor de depósito maior que zero, com até duas casas decimais.' },
  LOTE_ITEM_JA_EM_LEILAO: { status: 409, message: 'Este item já está em outro lote ativo.' },
  LOTE_CANCELAR_COM_LANCES: { status: 409, message: 'Este lote já recebeu lances e não pode ser cancelado.' },
  LOTE_CANCELAR_ENCERRADO: { status: 409, message: 'Este lote já foi encerrado.' },
  LOTE_NAO_E_SEU: { status: 403, message: 'Você só pode gerenciar os seus próprios lotes.' },
  BUSCA_INDISPONIVEL: { status: 503, message: 'A busca de itens está indisponível no momento. Você ainda pode usar itens consultados recentemente.' },
  BUSCA_LIMITE_ATINGIDO: { status: 429, message: 'Muitas buscas em pouco tempo. Tente de novo em instantes.' },
  ITEM_INDISPONIVEL: { status: 404, message: 'Este item não está mais disponível na fonte.' },
  COMPROVANTE_NAO_ENCONTRADO: { status: 404, message: 'Comprovante não encontrado.' },
  ERRO_INTERNO: { status: 500, message: 'Algo deu errado. Tente novamente em instantes.' },
  TURNSTILE_FALHOU: { status: 403, message: 'Não conseguimos confirmar que você é humano. Tente de novo.' },
} as const;
export type ErrorCode = keyof typeof ERRORS;

/** Corpo padrão de toda resposta de erro. `data` traz dados úteis (mínimo aceito, saldo disponível, campos inválidos...). */
export interface ApiError {
  code: ErrorCode;
  message: string;
  data?: Record<string, unknown>;
}
