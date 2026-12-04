# Nexauren Discover — About, FAQ and legal content framework

> Working drafts only. These pages must be reviewed against the actual legal entity, operating countries, data providers, retention settings and applicable law before public launch. Do not publish placeholder contact details or claim certifications that have not been obtained.

## Public information pages

The footer and account menus should link to:
- About Nexauren Discover
- Help Centre / FAQ
- Contact and support (publish only after a real support address or contact form exists)
- Privacy Policy
- Terms of Service
- Community Guidelines
- Intellectual Property and Content Reports
- Cookie and analytics notice, if non-essential cookies or analytics are used
- Accessibility statement

All pages need clear update dates, a language selector and links to related policies.

## About — Portuguese starting copy

**Nexauren Discover é uma plataforma para descobrir criações e conhecer quem as desenvolve.** Reúne aplicações, software, ferramentas online, websites, jogos, projetos educativos, arte, música, livros, produtos e serviços num espaço organizado por categorias.

Os visitantes podem explorar projetos, conhecer os seus criadores e guardar ou avaliar publicações quando essas funcionalidades estiverem disponíveis. Os criadores podem apresentar o seu trabalho através de perfis e páginas próprias, com informações, imagens e ligações oficiais.

O objetivo é tornar boas criações mais fáceis de encontrar, independentemente da dimensão do criador ou do local onde trabalha.

## FAQ — Portuguese starting copy

### O que é o Nexauren Discover?
É uma plataforma de descoberta de aplicações, ferramentas, websites, jogos, projetos criativos, recursos educativos, produtos e serviços.

### Preciso de uma conta para explorar?
A exploração de conteúdo público deve estar disponível sem conta. Uma conta será necessária para funcionalidades que envolvam ações pessoais, como guardar, avaliar, comentar ou seguir criadores.

### Qual é a diferença entre uma conta pessoal e uma conta de criador?
Uma conta pessoal permite participar na comunidade. Uma conta de criador acrescenta um perfil público e ferramentas de publicação e análise. A pessoa pode começar com uma conta pessoal e criar um perfil de criador depois, sem duplicar o login.

### Como publico uma criação?
O criador prepara uma página com nome, descrição, categoria, etiquetas, imagem e ligações. A publicação pode passar por revisão antes de ficar pública.

### Que tipos de projetos posso apresentar?
Aplicações, software, websites, ferramentas, jogos, projetos educativos, arte, música, livros, vídeo, produtos e serviços que respeitem as regras da comunidade.

### A publicação é automaticamente aprovada?
Não. O estado de cada submissão deve ser apresentado de forma clara. A revisão pode pedir alterações ou rejeitar conteúdo que viole as regras.

### O Nexauren Discover garante a qualidade ou segurança de aplicações externas?
Não. As páginas devem apresentar informação fornecida pelo criador e ligações externas. Os utilizadores devem verificar o destino, as permissões e as condições do serviço externo antes de instalar, comprar ou fornecer dados.

### Posso denunciar uma publicação?
Sim. Cada página pública deve oferecer uma forma de denunciar spam, fraude, falsificação de identidade, conteúdo prejudicial, ligações quebradas, questões de privacidade ou violação de direitos.

### O serviço é gratuito?
Não anunciar preços, planos ou funcionalidades pagas até estarem definidos e efetivamente disponíveis. A resposta pública deve refletir o modelo comercial real na data de publicação.

### Como altero ou elimino a minha conta?
A Central de Ajuda deve explicar o processo real de gestão e eliminação, incluindo o que acontece a publicações públicas, comentários, relatórios e registos que tenham de ser conservados por motivos legítimos.

## Privacy Policy — sections required before launch

The final policy must explain in plain language:

1. **Who is responsible:** full legal entity or operator name, address and privacy contact. These values are not yet supplied in this draft.
2. **Information collected:** Firebase UID; email and verification state; display name; preferred language; optional creator profile fields; public submissions and media; follows, favourites, reviews, comments and reports; technical/security logs and platform usage metrics.
3. **Why it is used:** account access, profile and publishing features, discovery and search, moderation, abuse prevention, support, analytics and legal obligations.
4. **Service providers:** Firebase Authentication and Cloud Firestore; Cloudflare Workers is used for static web hosting. Cloud Storage for Firebase is optional and requires the Blaze billing plan. Confirm which providers are actually enabled in production and what data each receives.
5. **Public information:** explain that creator profiles and approved public discoveries are visible to anyone and may be indexed by search engines.
6. **Retention:** specify the actual retention periods for account data, drafts, deleted content, reports, audit logs and backups. Do not invent durations.
7. **Security:** describe safeguards factually and avoid promising that any online service is completely secure.
8. **International transfers:** identify relevant provider locations and transfer safeguards after checking their current contracts and settings.
9. **User choices and rights:** access, correction, deletion, objection or other applicable rights, with a real contact process and response procedure.
10. **Children and age limits:** set a minimum age and any parental-consent process only after legal review for intended markets. Do not guess an age threshold.
11. **Changes:** explain how material policy updates will be announced and show an effective date.

## Terms of Service — sections required before launch

- Eligibility and account accuracy.
- Account security and responsibility for sign-in methods.
- Personal-user and creator account modes.
- Creator ownership of submitted work and permission for Nexauren to host, display, resize, cache and promote it as necessary to operate the service.
- Creator warranties that they have rights to the text, images, software, trademarks and other content they submit.
- Prohibited content and conduct: scams, malware, impersonation, harassment, illegal content, spam, deceptive claims and rights violations.
- Publication review, takedowns, account restrictions and appeal process.
- Third-party destinations, downloads, payments and services are controlled by their operators.
- Service availability, changes and discontinuation.
- Limits of liability and governing law, to be reviewed by a qualified professional for the operator's jurisdictions.
- Contact and dispute process.
- Effective date and version history.

## Community Guidelines — core rules

- Publish work you own or have permission to share.
- Describe features, prices, platform support and availability accurately.
- Do not impersonate another creator or brand.
- Do not publish malware, phishing, scams or unsafe download links.
- Do not harass, threaten or expose private information about others.
- Do not manipulate ratings, favourites, comments or traffic.
- Mark adult, sensitive or potentially harmful material appropriately; define category-specific restrictions before accepting such content.
- Use the report mechanism for suspected violations rather than starting public disputes.

## Intellectual Property / reporting page

Provide a structured report form with:
- Reporter name and contact email.
- Type of claim (copyright, trademark, privacy or other).
- Exact public URL(s).
- Explanation of the rights or privacy concern.
- Evidence or official reference links.
- Good-faith and accuracy declaration.
- Confirmation that submitting the form does not guarantee automatic removal.

The current Worker is a static host and does not provide a rights-request API. Build a Firebase-backed submission workflow with restricted access for the moderation team before publishing this form.

## Publication and launch checks

Before these pages go live:
- Confirm the legal operator and privacy contact.
- Confirm whether Firebase email verification is mandatory and how Google sign-in verification is handled.
- Confirm whether Firebase Storage will be enabled, the billing plan, bucket location and budget controls.
- Confirm Cloudflare/Firebase data processing terms and relevant regions.
- Define account age policy and parental-consent handling.
- Define retention periods and deletion workflow.
- Make the account deletion process real before promising it in the policy.
- Translate and review every legal page with qualified language reviewers.
- Add the effective date, version and change history.
