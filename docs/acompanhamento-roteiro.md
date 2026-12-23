# Roteiro do acompanhamento (textos aprovados pelo dono em 22/12)
A Bia é a personagem de IA dos vídeos (`docs/vsl/briefing.md`). Ela aparece sem título: "a Bia e a equipe do Efeito Biquíni". O perfil do WhatsApp é "Bia · Efeito Biquíni".

## Dia 0 (ela manda "Oi Bia, quero começar meu acompanhamento")
- Bia: Oii, {nome}! 💚 Que bom te ver aqui. A partir de agora a gente vai junto, todo dia, até você pegar o jeito.
- Bia: Já li a sua ficha: você quer {objetivo} e o seu melhor horário é {horario}. Vou te chamar nesse horário, combinado?
- Bia: Pra começar, me manda uma foto de costas do seu dia 0 (de biquíni, calcinha ou legging). É só pra você comparar depois 📸
- [foto]
- Bia: Recebi ✅ Amanhã é o seu dia 1. E hoje à noite não esquece do seu Lanche da Cama 🌙

## Check-in (dias 1 a 7, no horário dela)
- Bia: Bom dia, {nome}! ☀️ Dia {n}. Já fez o seu ritual? Quando terminar, me manda a foto de hoje 📸
- [foto]
- Bia: Recebi! 🔥 Me conta: onde você sentiu mais hoje, e o que está achando até agora?
- A resposta dela leva ao ramo correspondente (abaixo).

## Ramos da triagem
- **Sentiu na coxa:** Isso é super comum agora: é o seu bumbum ainda meio dormindo e a coxa fazendo o trabalho dele. / Amanhã, na ponte, empurra o chão pelo calcanhar (não pela ponta do pé) e segura o bumbum apertadinho 2 segundos lá em cima. Me conta se mudou? 💪
- **Sentiu no bumbum:** Issooo! 🔥 Sentir no bumbum é sinal de que ele está acordando. Mantém assim, e amanhã tenta segurar 1 segundo a mais lá em cima.
- **Lombar ou joelho (leve):** Obrigada por me contar. Amanhã faz a ponte com os pés um pouco mais perto do bumbum e sobe só até onde ficar confortável. Se doer, para e me avisa.
- **Desanimada:** Ei, é normal sentir isso agora. O espelho é o último a mudar: primeiro o bumbum acorda, depois enche. Você já fez {n} dias, mais do que a maioria. Amanhã eu te chamo de novo 💚
- **Hoje não vai conseguir:** Tudo bem! Faz só a versão de 1 minuto: 3 pontes bem apertadas, ainda na cama. Já conta, e você não volta pro zero 😉
- **Gostando:** Ahh que bom!! 🥰 É assim que começa. Continua que amanhã tem mais.
- **Dor forte, saúde ou reclamação (vai para humano):** Entendi. Vou ver isso com a equipe agora e já te retorno, tá? Até lá, não faz o movimento que doeu 💚
- **Pergunta se é robô ou se é a Bia:** Aqui é a equipe da Bia 💚 A gente te acompanha pelo método, todo dia.
- **Não entendeu:** Não entendi direitinho 🙈 Me conta com outras palavras: onde você sentiu mais, no bumbum, na coxa ou na lombar?
  - Se não entender pela segunda vez, vai para humano.

## Dia 4 (especial)
Bia: Dia 4, {nome}. Vou te contar um segredo: é hoje que a maioria desiste, porque o espelho ainda não mudou. Mas o seu bumbum já está acordando por dentro. Faz o ritual e me manda a foto, que eu quero te ver passando do dia 4 💪

## Dia 7
- Bia: Dia 7! 🎉 Manda a foto de hoje do mesmo ângulo da do dia 0 e compara as duas: você nota alguma diferença?
- [resposta]
- Bia: Você chegou até aqui, e isso já muda tudo. Me conta em uma frase como foi essa semana? (Se você deixar, vira depoimento.)
- [depois: agradecimento (depoimento) ou o `pos_d7` 1x; vender mais dias fica como pendência futura do dono]

## Templates (aprovados em 23/12: boas-vindas e lembrete como utility, oferta como marketing)
- **eb_acomp_boas_vindas:** Olá, {{1}}. Seu acompanhamento do Efeito Biquíni foi ativado. Para começar, responda esta mensagem com uma foto de costas do seu dia 0.
- **eb_acomp_lembrete** (só quando a janela de 24 h fechou): Olá, {{1}}. Lembrete do seu acompanhamento Efeito Biquíni: hoje é o dia {{2}}. Quando fizer o seu ritual, responda esta mensagem com a sua foto.
  - Botões: "Fiz ✅" · "Preciso de ajuda" · "Parar lembretes"
