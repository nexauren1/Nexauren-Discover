# Nexauren Discover — critérios de aceitação da primeira versão

## Objetivo

O Nexauren Discover é uma plataforma de descoberta, não uma loja online. Uma pessoa apresenta algo que criou, desenvolveu, escreveu, desenhou, lançou ou organiza; outras pessoas descobrem, conhecem o autor e visitam a ligação oficial. A V1 não inclui carrinho, checkout ou pagamento.

## Fluxo do criador

1. A exploração pública funciona sem conta.
2. Para apresentar uma descoberta, o utilizador inicia sessão com uma conta confirmada e ativa um perfil de criador.
3. O formulário cria um rascunho com nome, frase de apresentação, descrição curta e completa, tipo de descoberta, categoria, etiquetas e destino oficial.
4. O criador pode carregar uma imagem de capa e imagens de galeria, ver pré-visualizações e substituir imagens.
5. A capa passa a ser a imagem social por omissão. O criador pode definir outra imagem, título SEO, descrição SEO, texto alternativo e etiquetas relevantes.
6. O rascunho guarda-se antes de a categoria/etiquetas estarem completas, para permitir começar o trabalho e carregar a capa. As regras de completude são verificadas ao submeter.
7. O rascunho e as imagens continuam disponíveis depois de fechar e reabrir o editor.
8. A submissão passa por revisão. O autor vê claramente o estado e o motivo das alterações pedidas.
9. Depois da aprovação, a descoberta recebe um URL permanente e uma página pública com a identidade do criador, imagens, descrição e ligação principal.

## Descoberta pública

- Feed com pesquisa, categorias e ordenação compreensível.
- Cartões com imagem, nome, frase curta, categoria e criador.
- Páginas acessíveis, responsivas e com chamadas à ação claras.
- Guardar, gostar, seguir e avaliar mostram estados de sucesso, carregamento e erro.
- A página pública devolve metadados Open Graph e Twitter, imagem absoluta e dados estruturados no HTML inicial para partilha e indexação.
- O utilizador percebe quando não há resultados, quando a página está a carregar ou quando ocorreu um erro.

## Administração e notificações

- A rota `/admin` exige uma conta com associação `owner` ou `administrator`.
- A administração mostra estado de revisão, publicações, criadores e relatórios.
- A secção Web Push permite enviar um título, mensagem e ligação interna apenas a navegadores inscritos.
- A página mostra contagem de inscrições, configuração do serviço e histórico.
- Um envio aceite pelo FCM não é apresentado como prova de entrega ou leitura.

## Verificações antes de anunciar a V1

- Registo/login, confirmação de email e ativação de criador.
- Criar, guardar, reabrir e editar rascunho.
- Carregar uma capa com ImageKit e confirmar persistência no D1.
- Confirmar que a capa aparece como imagem social por omissão e que o criador a pode substituir.
- Submeter, rever, aprovar e publicar.
- Abrir a página publicada em Chrome mobile e desktop.
- Verificar título, descrição, canonical, OG image, Twitter image e dados estruturados com um crawler de partilha.
- Testar notificações com dois navegadores inscritos, em primeiro plano e em segundo plano.
- Executar os testes automáticos do workflow de deploy em `main`.

## Referências de produto

Product Hunt e BetaList demonstram padrões úteis para descoberta: proposta de valor clara, páginas permanentes, identidade do criador, descrição compreensível, imagens de apresentação e curadoria/revisão editorial. O Discover deve adaptar estes princípios à sua identidade própria.
