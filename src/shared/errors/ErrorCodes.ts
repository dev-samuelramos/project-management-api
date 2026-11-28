// Códigos de erro estáveis da API.
// O front-end deve decidir o que fazer pelo "code" e não pela mensagem (que pode mudar).
export const ErrorCodes = {
    // Requisição
    VALIDATION_ERROR: 'VALIDATION_ERROR',
    INVALID_JSON: 'INVALID_JSON',
    PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',

     // Autenticação
     UNAUTHORIZED: 'UNAUTHORIZED',
     INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
     TOKEN_MISSING: 'TOKEN_MISSING',
     TOKEN_INVALID: 'TOKEN_INVALID',
     TOKEN_EXPIRED: 'TOKEN_EXPIRED',

     // Autorização
     FORBIDDEN: 'FORBIDDEN',


      // Recursos
      NOT_FOUND: 'NOT_FOUND',
      ROUTE_NOT_FOUND: 'ROUTE_NOT_FOUND',
      CONFLICT: 'CONFLICT',
      EMAIL_ALREADY_EXISTS: 'EMAIL_ALREADY_EXISTS',

      // Infraestrutura
      RATE_LIMIT_EXCEEDED: 'RATE_LIMIT_EXCEEDED',
      INTERNAL_ERROR: 'INTERNAL_ERROR',
  } as const;


  // Tipo união com os valores acima: 'VALIDATION_ERROR' | 'INVALID_JSON' | ...
  export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes];