import { randomUUID } from 'node:crypto';
import { RequestHandler } from 'express';


// Só aceita um id vindo do cliente/proxy se tiver formato seguro (evita log injection)
const VALID_ID = /^[A-Za-z0-9._-]{8,64}$/;


// Dá um identificador único a cada requisição. Aparece nos logs, nos erros e
// no header X-Request-Id, o que facilita muito achar "aquela requisição que deu erro".
export  const requestId: RequestHandler = (req, res, next) => {
    const incoming = req.header('x-request-id');
    const id = incoming && VALID_ID.test(incoming) ? incoming : randomUUID();


    req.requestId = id;
    res.setHeader('X-Request-Id', id);
    next();
};