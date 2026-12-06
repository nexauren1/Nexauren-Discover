function escapeHtml(value){
  return String(value??"").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
}
const legalContent={
  en:{
    privacy:{
      title:"Privacy Policy",
      lead:"How Nexauren Discover handles account information, published content, images and third-party analytics.",
      sections:[
        ["Information we handle","When you create an account, Firebase Authentication processes your sign-in details. Discover stores the profile information you provide, creator profiles, discoveries, images, links and community activity such as saved items, follows, likes, comments, reviews and reports."],
        ["Where information is stored","Core Discover records are stored in Cloudflare D1. Authentication is provided by Firebase. Images uploaded to Discover are stored and delivered through ImageKit. These providers process information to operate the service under their own terms and privacy documentation."],
        ["Google Analytics on creator discoveries","A creator may optionally add a Google Analytics 4 Measurement ID to an individual discovery. When that discovery is opened, the Google Analytics tag configured by that creator can send page and interaction data directly to the creator's Google Analytics property. Nexauren Discover does not receive the creator's Analytics reports and cannot access that creator's Google account. Creators are responsible for explaining this tracking to visitors and obtaining any consent required by the laws that apply to them."],
        ["No Discover traffic dashboard","Nexauren Discover does not provide its own page-view or visitor-count dashboard. The platform's previous first-party search-interest collection and page-view counters are not used for new traffic reporting. Google Analytics data configured by a creator is available in that creator's Google Analytics account."],
        ["Essential browser storage","The site may use local browser storage for essential preferences such as theme, language and data-saver settings. These preferences help the interface work and are not a Discover traffic-statistics system."],
        ["Public information and third-party links","Published discoveries and creator profiles are public. A discovery may link to an external website or service. When you leave Discover, the destination's privacy practices apply."],
        ["Your choices and requests","You can edit information in your account or creator studio where those controls are available. Use the in-platform reporting and rights-request tools for privacy, safety or content concerns. Requests will be reviewed in accordance with applicable requirements."],
        ["Policy updates","We may update this policy as the product changes. The latest version will be published on this page."]
      ]
    },
    terms:{
      title:"Terms of Service",
      lead:"Rules for using Nexauren Discover to present and explore digital projects and other discoveries.",
      sections:[
        ["What the service provides","Nexauren Discover is a discovery and creator platform for applications, tools, websites, games, educational resources, creative work, services and other public projects. It is not an online store and does not provide checkout, payment processing or a guarantee that an external product is available."],
        ["Your account","Keep your sign-in credentials secure and provide accurate account information. You are responsible for activity performed through your account. We may restrict access when needed to protect users or the service."],
        ["Content you submit","You must have the rights and permissions needed to upload, publish and share your text, images, logos, videos and links. Your content must be accurate, lawful and not misleading. You retain ownership of your content; you give Nexauren Discover permission to host, reproduce, format and display it as needed to operate, promote and improve the platform."],
        ["External products and links","Creators are responsible for their projects, claims, downloads, products and linked destinations. Visitors should review external terms, safety, privacy and payment conditions before using a third-party service. Nexauren Discover is not a party to transactions or agreements made elsewhere."],
        ["Prohibited use","Do not publish malware, scams, impersonation, spam, stolen material, unlawful content, deceptive downloads or content that harasses, threatens or exploits others. Do not attempt to disrupt, probe or bypass platform security or moderation."],
        ["Review and moderation","Discover may review, label, limit, reject, unpublish or remove submissions and may restrict accounts that violate these terms or create risk. A featured placement is not an endorsement, warranty or security certification."],
        ["Availability and liability","We work to keep the service available and accurate, but features may change and interruptions can occur. To the extent permitted by law, the platform is provided without a guarantee that third-party projects or services are safe, suitable or continuously available."],
        ["Changes to these terms","Updated terms will be published on this page. Continued use after an update means you accept the revised terms, to the extent permitted by applicable law."]
      ]
    },
    "community-guidelines":{
      title:"Community Guidelines",
      lead:"Help keep discovery useful, trustworthy and respectful for creators and visitors.",
      sections:[
        ["Be authentic","Present projects honestly. Use accurate names, descriptions, screenshots and links. Do not impersonate a person, company, product or official service."],
        ["Respect ownership","Only upload images, text, logos, music and other material that you created or are authorised to use. Credit sources where appropriate."],
        ["Keep visitors safe","Do not distribute malware, credential theft, deceptive installers, phishing links, fraudulent offers or instructions designed to harm people or devices."],
        ["No abuse or spam","No harassment, threats, hate, targeted humiliation, repeated unsolicited promotion, fake engagement or misleading redirects."],
        ["Use appropriate media","Images and previews must represent the discovery and must not expose private information or include unlawful or exploitative material."],
        ["Moderation and reports","Visitors can report a discovery from its page. Moderators may request changes, restrict visibility or remove content when these guidelines are breached."]
      ]
    },
    copyright:{
      title:"Copyright and Rights Requests",
      lead:"Use this page to report content that you believe infringes copyright, trademark, privacy or another legal right.",
      sections:[
        ["What to include","Submit the exact URL of the discovery or image, identify the material at issue, explain which right you hold, and provide enough information for us to locate and assess the content."],
        ["Your contact details","Include your name or organisation, a working contact method and, when relevant, evidence that you are the rights holder or authorised representative. Do not include passwords or unrelated sensitive information."],
        ["Good-faith statement","Explain why you believe the use is unauthorised and confirm that the information in your request is accurate to the best of your knowledge."],
        ["Submit a request","Use the rights-request or report controls available within Nexauren Discover. We may ask for clarification, restrict access while reviewing a request, or restore content if the report is not substantiated."],
        ["Misuse of the process","Knowingly submitting false or misleading rights claims may lead to account restrictions or other consequences where permitted by law."]
      ]
    }
  },
  pt:{
    privacy:{
      title:"Política de Privacidade",
      lead:"Como o Nexauren Discover trata informações de conta, conteúdo publicado, imagens e análise de terceiros.",
      sections:[
        ["Informações tratadas","Quando crias uma conta, a Firebase Authentication processa os teus dados de início de sessão. O Discover guarda as informações de perfil fornecidas, perfis de criador, descobertas, imagens, ligações e atividade comunitária, como itens guardados, seguidores, gostos, comentários, avaliações e denúncias."],
        ["Onde os dados são guardados","Os registos principais do Discover ficam no Cloudflare D1. A autenticação é fornecida pelo Firebase. As imagens carregadas são armazenadas e distribuídas através do ImageKit. Estes fornecedores processam informações para operar o serviço, de acordo com os seus próprios termos e políticas."],
        ["Google Analytics nas descobertas","O criador pode, opcionalmente, adicionar um Measurement ID do Google Analytics 4 a uma descoberta específica. Quando essa descoberta é aberta, a etiqueta Google Analytics configurada pelo criador pode enviar dados de páginas e interações diretamente para a propriedade Analytics do criador. O Nexauren Discover não recebe os relatórios Analytics do criador nem acede à sua conta Google. O criador é responsável por informar os visitantes e obter os consentimentos exigidos pelas leis aplicáveis."],
        ["Sem painel próprio de tráfego","O Nexauren Discover não disponibiliza um painel próprio de visualizações ou visitantes. A recolha anterior de interesses de pesquisa e os contadores próprios de visualizações deixaram de ser usados para novos relatórios de tráfego. Os dados Google Analytics configurados pelo criador ficam disponíveis na conta Google Analytics desse criador."],
        ["Armazenamento essencial no navegador","O site pode usar o armazenamento local do navegador para preferências essenciais, como tema, idioma e poupança de dados. Estas preferências ajudam a interface a funcionar e não constituem um sistema de estatísticas de tráfego do Discover."],
        ["Informação pública e ligações externas","As descobertas publicadas e os perfis de criador são públicos. Uma descoberta pode conter ligações para sites ou serviços externos. Quando sais do Discover, aplicam-se as práticas de privacidade do destino."],
        ["As tuas opções e pedidos","Podes editar as informações da conta ou do perfil de criador nos controlos disponíveis. Usa as ferramentas de denúncia e pedidos de direitos dentro da plataforma para questões de privacidade, segurança ou conteúdo. Os pedidos serão analisados de acordo com os requisitos aplicáveis."],
        ["Atualizações","Esta política poderá ser atualizada à medida que o produto evolui. A versão mais recente será publicada nesta página."]
      ]
    },
    terms:{
      title:"Termos de Serviço",
      lead:"Regras para utilizar o Nexauren Discover na apresentação e exploração de projetos digitais e outras descobertas.",
      sections:[
        ["O que o serviço oferece","O Nexauren Discover é uma plataforma de descoberta e criadores para aplicações, ferramentas, websites, jogos, recursos educativos, criações, serviços e outros projetos públicos. Não é uma loja online e não disponibiliza carrinho, pagamentos ou garantia de disponibilidade de produtos externos."],
        ["A tua conta","Mantém os dados de acesso seguros e fornece informações corretas. És responsável pela atividade realizada através da tua conta. Podemos restringir o acesso quando necessário para proteger os utilizadores ou o serviço."],
        ["Conteúdo enviado","Deves possuir os direitos e autorizações necessários para carregar, publicar e partilhar textos, imagens, logótipos, vídeos e ligações. O conteúdo deve ser correto, legal e não enganador. Continuas a ser titular do teu conteúdo; concedes ao Nexauren Discover autorização para o alojar, reproduzir, formatar e apresentar na medida necessária para operar, divulgar e melhorar a plataforma."],
        ["Produtos e ligações externas","Os criadores são responsáveis pelos seus projetos, afirmações, downloads, produtos e destinos ligados. Os visitantes devem verificar os termos, segurança, privacidade e condições de pagamento de serviços externos. O Nexauren Discover não é parte de transações ou acordos realizados noutros serviços."],
        ["Utilizações proibidas","Não publiques malware, burlas, usurpação de identidade, spam, material roubado, conteúdo ilegal, downloads enganosos ou conteúdo que assedie, ameace ou explore outras pessoas. Não tentes interromper, investigar ou contornar a segurança ou moderação da plataforma."],
        ["Revisão e moderação","O Discover pode rever, identificar, limitar, rejeitar, ocultar ou remover publicações e restringir contas que violem estes termos ou criem riscos. Um destaque não constitui aprovação, garantia ou certificação de segurança."],
        ["Disponibilidade e responsabilidade","Trabalhamos para manter o serviço disponível e correto, mas as funcionalidades podem mudar e podem ocorrer interrupções. Na medida permitida por lei, a plataforma é fornecida sem garantia de que projetos ou serviços de terceiros sejam seguros, adequados ou estejam sempre disponíveis."],
        ["Alterações aos termos","Os termos atualizados serão publicados nesta página. A continuação da utilização após uma atualização representa a aceitação dos termos revistos, na medida permitida pela lei aplicável."]
      ]
    },
    "community-guidelines":{
      title:"Regras da Comunidade",
      lead:"Ajuda a manter a descoberta útil, confiável e respeitosa para criadores e visitantes.",
      sections:[
        ["Sê autêntico","Apresenta os projetos com honestidade. Usa nomes, descrições, capturas de ecrã e ligações corretas. Não imites pessoas, empresas, produtos ou serviços oficiais."],
        ["Respeita os direitos","Carrega apenas imagens, textos, logótipos, músicas e outros materiais que tenhas criado ou estejas autorizado a utilizar. Dá crédito às fontes quando apropriado."],
        ["Protege os visitantes","Não distribuas malware, roubo de credenciais, instaladores enganosos, ligações de phishing, ofertas fraudulentas ou instruções destinadas a prejudicar pessoas ou dispositivos."],
        ["Sem abuso ou spam","Não são permitidos assédio, ameaças, discurso de ódio, humilhação dirigida, promoção repetitiva não solicitada, interações falsas ou redirecionamentos enganosos."],
        ["Usa imagens adequadas","As imagens e pré-visualizações devem representar a descoberta e não devem expor informações privadas nem conter material ilegal ou exploratório."],
        ["Moderação e denúncias","Os visitantes podem denunciar uma descoberta na respetiva página. A moderação pode pedir alterações, limitar a visibilidade ou remover conteúdo que viole estas regras."]
      ]
    },
    copyright:{
      title:"Direitos de Autor e Pedidos de Direitos",
      lead:"Utiliza esta página para denunciar conteúdo que consideres violar direitos de autor, marca, privacidade ou outros direitos legais.",
      sections:[
        ["O que incluir","Indica o URL exato da descoberta ou imagem, identifica o material em causa, explica qual o direito que deténs e fornece informação suficiente para localizarmos e avaliarmos o conteúdo."],
        ["Os teus contactos","Inclui o teu nome ou organização, um contacto válido e, quando relevante, prova de que és titular dos direitos ou representante autorizado. Não envies palavras-passe nem informação sensível sem relação com o pedido."],
        ["Declaração de boa-fé","Explica por que motivo consideras que a utilização não está autorizada e confirma que as informações do pedido são corretas segundo o teu conhecimento."],
        ["Enviar um pedido","Usa os controlos de pedidos de direitos ou denúncias disponíveis no Nexauren Discover. Podemos pedir esclarecimentos, restringir temporariamente o acesso durante a análise ou repor o conteúdo quando a denúncia não for fundamentada."],
        ["Utilização indevida do processo","A apresentação consciente de pedidos de direitos falsos ou enganosos pode levar a restrições da conta ou outras consequências permitidas por lei."]
      ]
    }
  }
};
export function renderLegalPage(page){
  const language=String(document.documentElement.lang||"en").toLowerCase().startsWith("pt")?"pt":"en";
  const data=legalContent[language][page]||legalContent.en[page];
  if(!data)return '<section class="legal-page"><h1>Document not found</h1></section>';
  const seoTitles={
    privacy:"Privacy Policy | Nexauren Discover",
    terms:"Terms of Service | Nexauren Discover",
    "community-guidelines":"Community Guidelines | Nexauren Discover",
    copyright:"Copyright & Rights Requests | Nexauren Discover"
  };
  const seoDescriptions={
    privacy:"Learn how Nexauren Discover handles account information, creator content, uploaded images and optional Google Analytics tracking.",
    terms:"Read the terms governing Nexauren Discover accounts, creator submissions, moderation, external projects and links.",
    "community-guidelines":"Review the standards that keep Nexauren Discover useful, authentic, safe and respectful.",
    copyright:"Find out how to report copyright, trademark, privacy and other intellectual-property concerns on Nexauren Discover."
  };
  document.title=seoTitles[page]||"Nexauren Discover | Legal";
  const description=document.querySelector('meta[name="description"]');
  if(description)description.content=seoDescriptions[page]||"Legal information for Nexauren Discover.";
  const ogTitle=document.querySelector('meta[property="og:title"]');
  if(ogTitle)ogTitle.content=document.title;
  const ogDescription=document.querySelector('meta[property="og:description"]');
  if(ogDescription)ogDescription.content=seoDescriptions[page]||"Legal information for Nexauren Discover.";
  const canonical=document.querySelector('link[rel="canonical"]');
  if(canonical)canonical.href=location.origin+"/"+page;
  const updated=language==="pt"?"Atualizado em 6 de dezembro de 2026":"Last updated: December 6, 2026";
  return '<article class="legal-page"><header class="legal-page-hero"><span class="eyebrow">NEXAUREN DISCOVER · LEGAL</span><h1>'+escapeHtml(data.title)+'</h1><p>'+escapeHtml(data.lead)+'</p><small>'+updated+'</small></header><div class="legal-section-list">'+data.sections.map((section,index)=>'<section class="legal-section"><span class="legal-section-number">'+String(index+1).padStart(2,"0")+'</span><div><h2>'+escapeHtml(section[0])+'</h2><p>'+escapeHtml(section[1])+'</p></div></section>').join("")+'</div></article>';
}
