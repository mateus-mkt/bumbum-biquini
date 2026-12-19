/* Conteúdo dos bônus (3 do ritual + Protocolo Véspera, o bônus de época) + copy das ofertas dentro do app. Escrito direto na dor. (REVISAR: PENDENCIAS #38) */

export const BONUS = {
  pose: {
    title: 'Pose de Biquíni',
    hook: 'Enquanto o seu bumbum acorda, ninguém precisa ver ele achatado. 5 jeitos de ficar em pé e sentar que valorizam o bumbum NA HORA, na praia e na foto.',
    items: [
      { img: 'pose-1', t: '1. De lado, peso na perna de trás', how: 'Vire meio de lado (uns 45°). Jogue o peso do corpo na perna de trás e dobre de leve o joelho da frente. O quadril vai pra trás e o bumbum ganha curva.', err: 'O erro que achata: ficar de frente, com o peso dividido nos dois pés.' },
      { img: 'pose-2', t: '2. Ponta do pé da frente', how: 'Apoie só a ponta do pé da frente no chão, com o calcanhar levantado. A perna alonga e o bumbum empina sozinho.', err: 'O erro que achata: pé chapado no chão e perna reta.' },
      { img: 'pose-3', t: '3. Joelho cruzado', how: 'Em pé, cruze um joelho na frente do outro e gire o tronco de leve pra câmera. Cintura fina, quadril marcado.', err: 'O erro que achata: pernas abertas e esticadas, “em posição de sentido”.' },
      { img: 'pose-4', t: '4. Sentada na canga', how: 'Sente de lado, apoiada num lado do quadril, com as duas pernas dobradas pro mesmo lado e uma mão apoiada atrás.', err: 'O erro que achata: sentar reta com as pernas esticadas. O bumbum espalha e some.' },
      { img: 'pose-5', t: '5. A foto de costas que você nunca mais vai apagar', how: 'Afaste um pé do outro, peso numa perna só, olhe por cima do ombro. Peça pra pessoa fotografar na ALTURA DO QUADRIL.', err: 'O erro que achata: câmera de cima pra baixo. Encurta e achata tudo.' },
    ],
    tipImg: 'pose-dica', tip: 'Truque final: 2 segundos antes do clique, aperte o bumbum. Ninguém vê. A foto vê.',
  },
  rua: {
    title: 'Bumbum na Rua',
    hook: 'Seu bumbum passou anos desligado. Esses 3 gatilhos do dia a dia fazem ele trabalhar sem 1 minuto extra, no meio de todo mundo, sem ninguém perceber.',
    items: [
      { img: 'rua-1', t: '1. Escada', how: 'Apoie o pé INTEIRO no degrau, calcanhar incluso, e suba empurrando pelo calcanhar. Aperte o bumbum quando a perna esticar. Cada lance de escada vale 1 série.', err: 'Sentiu só a coxa? Você está subindo na ponta do pé. Volta pro calcanhar.' },
      { img: 'rua-2', t: '2. Fila', how: 'Em pé na fila do mercado, do banco, do ônibus: aperte o bumbum por 5 segundos, solte por 5. Faça 10 vezes.', err: 'Não prenda a respiração e não trave o joelho.' },
      { img: 'rua-3', t: '3. Pia', how: 'Lavando a louça ou escovando os dentes: leve uma perna um pouco pra trás, joelho esticado, e aperte o bumbum por 3 segundos. 10 vezes de cada lado.', err: 'O tronco fica reto. Quem levanta a perna é o bumbum, não a lombar.' },
    ],
    tip: 'Regra de ouro: se você não sente o BUMBUM, a coxa está roubando o trabalho dele de novo. Devagar e apertando.',
  },
  certo: {
    title: 'Biquíni Certo',
    hero: 'certo', hook: 'Não é o seu bumbum que está errado. Muitas vezes é o biquíni. Ache o seu formato e veja o que valoriza e o que achata.',
    table: [
      { f: 'Caído', yes: 'Calcinha de cintura média ou alta, com franzido atrás. Cor clara ou estampa na parte de trás.', no: 'Calcinha muito baixa e lisa, sem franzido.' },
      { f: 'Achatado / reto', yes: 'Franzido, drapeado, babado ou laço atrás. Estampa grande, cor viva, tecido com textura (canelado, crochê).', no: 'Preto liso e tecido liso e esticado.' },
      { f: '“Quadrado”', yes: 'Corte cavado na lateral (asa-delta / high-leg): alonga e arredonda. Laterais finas de amarrar.', no: 'Sunquíni ou hot pant reta na lateral.' },
      { f: 'Sem volume', yes: 'Franzido atrás + top chamativo pra equilibrar. Cor clara, brilho ou textura.', no: 'Modelo minúsculo e liso, em cor escura.' },
    ],
    tip: 'Regra da cor: escuro diminui, claro e brilho aumentam. Use a cor clara ONDE você quer volume.',
  },
  /* Protocolo Véspera. Na página de oferta é o bônus de época (epoca.js muda só o nome lá). NO APP: só o nome do produto, sem citar época/data comemorativa (decisão do dono, 17/12).
     Também é produto (CONFIG.products.vespera, R$ 19,90, no kit): fica FORA da lista de bônus do ritual e aparece no catálogo.
     Liberado por compra ou por ter comprado o ritual dentro de uma época (entitlements.has). Capa: capa-vespera-v1.webp (17/12). */
  vespera: {
    title: 'Protocolo Véspera',
    hook: 'Uma festa, uma viagem, um casamento, uma foto: a manhã de um dia importante tem roteiro. A peça que valoriza, 2 minutos de ativação antes de se vestir e a pose da foto.',
    items: [
      { t: '1. Na véspera: separe a peça certa', how: 'Escolha a roupa na noite anterior, com calma. Pro bumbum aparecer: tecido com um pouco de elastano, que acompanha o corpo; cintura alta marcando a cintura; bolso de trás pequeno e alto. No vestido, tecido que cai, nem duro nem grudado.', err: 'O erro que achata: decidir na correria e pegar a roupa mais larga do armário “pra disfarçar”. Bolso grande e baixo também achata.' },
      { t: '2. Ao acordar: o seu ritual, na cama', how: 'Faça o ritual de 7 minutos como em qualquer dia, antes de levantar. Dia importante não é dia de testar exercício novo: é dia de fazer o que você já sabe fazer.', err: 'O erro: fazer o dobro “pra compensar” e passar o dia sentindo a coxa em vez do bumbum.' },
      { t: '3. 2 minutos antes de se vestir: a ativação', how: 'Em pé, do lado da cama: aperte o bumbum com força por 5 segundos e solte, 10 vezes. Depois apoie as mãos na cama, leve uma perna esticada pra trás e aperte o bumbum por 3 segundos, 10 vezes de cada lado. Você se veste sentindo o bumbum ligado.', err: 'Sentiu a lombar ou a coxa? Leve a perna menos alto e aperte mais devagar.' },
      { t: '4. Na hora da foto: a pose', how: 'Meio de lado, peso na perna de trás, joelho da frente dobrado de leve. Peça a foto na altura do quadril. 2 segundos antes do clique, aperte o bumbum. Mais poses no bônus Pose de Biquíni.', err: 'O erro que achata: foto de cima pra baixo, de frente, com o peso dividido nos dois pés.' },
      { t: '5. Durante o dia: sentou muito, levanta e liga', how: 'No jantar, na festa, na viagem: toda vez que levantar depois de muito tempo sentada, aperte o bumbum 5 vezes antes do primeiro passo. É o gatilho do Bumbum na Rua, no dia que importa.', err: 'Não precisa sair da mesa nem chamar atenção: ninguém vê.' },
    ],
    tip: 'Use o Protocolo Véspera em qualquer data que importa pra você. Ele não substitui o ritual de todo dia: é o roteiro da manhã especial.',
  },
};

export const OFFERS = {
  acelerador: {
    title: 'Bumbum Sob Medida', ico: '🎯',
    shout: 'O RITUAL ACORDA O BUMBUM. O SEU PLANO FAZ VOCÊ CHEGAR NO DIA 21.',
    parabens: 'Parabéns pela decisão: você já tem o ritual. E é agora que a maioria larga, lá pelo dia 4.',
    text: 'Quase ninguém desiste porque o ritual não funciona. Desiste porque a rotina aperta, não vê mudança no espelho e ninguém acompanha. O Bumbum Sob Medida é o seu plano dentro do app: no seu horário, com o seu diário de evolução (fotos que só ficam no seu celular), a lupa que mostra onde sentir cada movimento e o ritual em áudio para os dias em que você não quer olhar para a tela.',
    itens: ['🎯 Meu Plano: relatório do seu perfil e a rotina no seu horário, com lembrete na agenda', '📸 Diário da Evolução: fotos e medidas só no seu aparelho, comparador antes × depois e vídeo-resumo', '🔍 Lupa do Movimento: câmera lenta, onde sentir, erro comum × certo e tira-dúvidas', '🎁 Ritual em Áudio (7 e 3 min): só dar play, de olhos fechados', '🎁 Plano Anti-Desistência: +3 escudos, mensagens de retomada e versão de 1 minuto', '🎁 10 Receitas rápidas com modo cozinha e lista de mercado automática'],
    cta: 'QUERO O MEU SOB MEDIDA →',
  },
  barriga: {
    title: 'Barriga de Biquíni', ico: '🔥',
    shout: 'SEU BUMBUM ACORDOU. AGORA É A BARRIGA QUE TE FAZ PEGAR A CANGA.',
    parabens: 'Você fez o que quase ninguém faz: 21 dias sem desistir. O bumbum acordou.',
    text: 'Aí você se olha de biquíni e o olho vai direto pra barriga. Boa parte do que a gente sente ali oscila de um dia pro outro. O Barriga de Biquíni são 14 dias de hábitos simples, uma respiração guiada e o Termômetro do Inchaço, que mostra como a SUA barriga reage ao que você faz. Pra você descobrir o que pesa e o que ajuda no seu corpo.',
    itens: ['Protocolo de 14 dias com checklist diário', 'Respiração guiada (2 minutos, na cama)', 'O que costuma pesar × o que cai bem', 'Termômetro do Inchaço: o gráfico da SUA barriga', 'Pausa Anti-Estufa: 3 minutos para o meio do expediente', 'Nova aba no seu app, na hora'],
    cta: 'QUERO TIRAR A CANGA →',
  },
  cha: {
    title: 'Shot Ativa Bumbum', ico: '🍵',
    shout: 'O SHOT DA MANHÃ DO BUMBUM.',
    parabens: 'Você já cuida do bumbum. Falta o hábito da manhã que fecha o ritual.',
    text: 'O ritual acorda o bumbum; o Shot Ativa Bumbum é o hábito de 2 minutos que fecha a sua manhã: um chá morno, sem açúcar, antes ou depois do ritual. 7 chás que você acha no mercado, o timer de preparo e uma agenda de 21 dias pronta, pra você só seguir.',
    itens: ['7 chás de mercado, com o jeito certo de fazer cada um', 'Timer de preparo no app', 'Agenda de 21 dias pronta: o que tomar em cada dia', '6 dicas pro shot ficar mais gostoso (água morna com limão, gengibre…)', 'Checklist no app, do lado do ritual'],
    cta: 'QUERO O MEU SHOT →',
  },
  lisinho: {
    title: 'Bumbum Lisinho', ico: '✨',
    shout: 'NÃO ADIANTA O BUMBUM EMPINAR E CHEGAR NO BIQUÍNI ÁSPERO.',
    parabens: 'Seu bumbum já está acordando. Agora é a pele dele que vai aparecer.',
    text: 'Bolinha, manchinha, pele de lixa: é isso que faz você puxar a canga mesmo com o bumbum mais bonito. O Bumbum Lisinho é a rotina de 5 minutos no banho pra pele do bumbum ficar lisinha e macia: o que fazer em cada dia da semana, a máscara de aveia que acalma a pele e os erros de roupa, depilação e sol que deixam bolinha. Sem esfregar e sem nada que agrida.',
    itens: ['✨ Rotina de 5 minutos no banho, dia a dia da semana', '🚿 Banho morno sem bucha: o jeito que não resseca', '🥣 Máscara de aveia 1x por semana: calma e maciez', '🧴 Hidratação na pele úmida: o passo que quase todo mundo pula', '🩲 Adeus bolinhas: roupa, depilação e protetor no bumbum', 'Checklist no app, do lado do ritual'],
    cta: 'QUERO O BUMBUM LISINHO →',
  },
  vespera: {
    title: 'Protocolo Véspera', ico: '🎁',
    shout: 'A MANHÃ DO DIA QUE IMPORTA TEM ROTEIRO.',
    parabens: 'Você já acorda o bumbum todo dia. Agora é o dia que todo mundo vai ver.',
    text: 'Uma festa, uma viagem, um casamento, uma foto: o dia importante não é dia de improvisar. O Protocolo Véspera é o roteiro dessa manhã, do jeito que você já faz o ritual: a peça que valoriza escolhida na véspera, o ritual na cama, 2 minutos de ativação antes de se vestir, a pose da foto e o gatilho pra religar o bumbum depois de muito tempo sentada.',
    itens: ['👗 Na véspera: como escolher a peça que valoriza (e a que achata)', '⚡ 2 minutos de ativação antes de se vestir', '📸 A pose da foto, com o ângulo certo', '🪑 O gatilho de 5 segundos depois de muito tempo sentada', 'Nova aba no seu app, na hora, pra usar em toda data que importa'],
    cta: 'QUERO O MEU ROTEIRO →',
  },
  cadeira: {
    title: 'Bumbum na Cadeira', ico: '🪑',
    shout: 'VOCÊ ACORDA O BUMBUM DE MANHÃ. A CADEIRA FAZ ELE DORMIR DE NOVO ÀS 10H.',
    parabens: 'Você já faz o ritual. Mas e as outras 8 horas sentada?',
    text: 'Cada hora sentada, o bumbum volta a desligar e a coxa assume. O Bumbum na Cadeira são 5 pausas de 1 minuto que você faz sentada, no trabalho ou no sofá, sem ninguém perceber, com um lembrete no app pra você não esquecer. O ritual acorda. As pausas mantêm ele ligado até a noite.',
    itens: ['🪑 5 pausas de 1 minuto: como fazer, onde sentir e o erro comum', '🤫 3 delas ninguém percebe: dá pra fazer em reunião', '⏰ Lembrete no app a cada 60 ou 90 minutos', '📊 Contador de pausas da semana', 'Nova aba no seu app, na hora'],
    cta: 'QUERO O BUMBUM LIGADO →',
  },
};
