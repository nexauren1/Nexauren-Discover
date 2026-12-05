# Nexauren Discover — configurar Web Push

O Discover usa Firebase Cloud Messaging (FCM) para enviar notificações do Worker Cloudflare para navegadores que aceitaram recebê-las. A subscrição é voluntária.

## 1. Chave pública VAPID

1. Abre o Firebase Console e seleciona o projeto Nexauren Discover.
2. Vai a **Project settings → Cloud Messaging → Web configuration / Web Push certificates**.
3. Gera ou copia a chave pública VAPID.
4. No GitHub, abre **Settings → Secrets and variables → Actions → Variables**.
5. Cria a variável `FIREBASE_WEB_PUSH_CERTIFICATE_KEY` e cola a chave pública completa.

Esta é uma chave pública. Não é a chave privada da conta de serviço.

## 2. Credencial privada do servidor

1. No Firebase Console, abre **Project settings → Service accounts** e gera uma chave JSON para uma conta de serviço do projeto.
2. No Google Cloud IAM, concede a essa conta a permissão `cloudmessaging.messages.create`. A função `roles/firebasecloudmessaging.admin` inclui essa permissão.
3. Na Cloudflare, abre **Workers & Pages → discover → Settings → Variables and Secrets**.
4. Cria um **Secret** chamado exatamente `FCM_SERVICE_ACCOUNT_JSON` e cola o JSON completo da chave privada.

Nunca coloques esse JSON no GitHub, no JavaScript público, numa variável pública, num issue ou numa mensagem. O Worker utiliza-o apenas no servidor para autenticar pedidos OAuth ao FCM.

Confirma também que a Firebase Cloud Messaging API está ativa no projeto Google Cloud.

## 3. Publicar e testar

1. Depois de guardares a variável VAPID no GitHub, executa um novo deploy de `main`.
2. Abre o Discover em HTTPS, inicia sessão e confirma o email.
3. Vai a **Conta → Notificações do Discover → Ativar notificações** e aceita a permissão do navegador.
4. Abre `/admin` com uma conta `owner` ou `administrator`. Confirma que existe pelo menos um navegador inscrito.
5. Envia uma notificação de teste com um título, mensagem e ligação interna.

O sistema só envia a utilizadores que tenham autorizado notificações. Um pedido aceite pelo FCM não garante que a notificação tenha sido apresentada ou lida; o dispositivo pode estar offline, ter bloqueado notificações ou ter removido a inscrição.

## 4. Implementação

- Service Worker em `/firebase-messaging-sw.js`.
- A chave VAPID pública é incluída no build pelo GitHub Actions.
- A chave privada permanece no Secret do Worker.
- O Firebase Installation ID (FID) é guardado na D1 existente.
- O envio usa FCM HTTP v1 e fica registado no histórico Admin.
- O cliente usa `register()` e `onRegistered()`, em vez da API antiga `getToken()`.

Documentação: [Firebase Cloud Messaging para Web](https://firebase.google.com/docs/cloud-messaging/web/get-started), [Firebase Cloud Messaging API](https://firebase.google.com/docs/reference/fcm/rest/v1/projects.messages) e [papel IAM Firebase Cloud Messaging Admin](https://cloud.google.com/iam/docs/roles-permissions/firebasecloudmessaging).
