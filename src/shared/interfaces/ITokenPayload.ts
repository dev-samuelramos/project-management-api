// Conteúdo (payload) do access token
export interface ITokenPayload {
    sub: string;    // id do usuário (campo padrão "subject" do JWT)
    email: string;
}

// Conteúdo do refresh token
export interface IRefreshTokenPayload {
    sub: string;    // id do usuário
    jti: string;    // id da linha na tabela refresh_tokens (identifica este token)
    family: string; // "família" da rotação: permite revogar toda a cadeia se houver reuso
}