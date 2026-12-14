/* Conteúdo dos 3 bônus + copy das ofertas dentro do app. Escrito direto na dor. (REVISAR: PENDENCIAS #38) */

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
};

export const OFFERS = {
  acelerador: {
    title: 'Prato Que Empina', ico: '🍽️',
    shout: 'O RITUAL ACORDA O BUMBUM. SÓ O PRATO FAZ ELE ENCHER.',
    parabens: 'Parabéns: o seu bumbum já está acordando. E é agora que a maioria estraga tudo.',
    text: 'Bumbum acordado sem o prato certo continua VAZIO. Pior: quem come mais “pra dar volume” enche a barriga, e o bumbum fica pra trás. Sabe aquela foto de biquíni em que a barriga aparece antes dele? O Prato Que Empina é o cardápio pronto que põe o volume onde você quer: 21 dias, 84 refeições, sem balança, sem contar caloria e sem passar fome.',
    itens: ['Regra do prato pela MÃO: você monta o prato certo em 5 segundos, em qualquer lugar', '84 refeições prontas, no mesmo ritmo dos seus 21 dias. É só seguir', 'Lista de compras de supermercado comum, semana por semana', 'Tabela de trocas (tem versão vegetariana): você nunca fica sem opção', '🎁 PRESENTE: 10 receitas de 3 a 10 minutos que enchem o bumbum'],
    cta: 'QUERO MEU BUMBUM CHEIO →',
  },
  lista: {
    title: 'Mercado do Bumbum', ico: '🛒',
    shout: 'O QUE PÔR NO CARRINHO PRA O BUMBUM ENCHER. E O QUE CORTAR HOJE.',
    parabens: 'Sem tempo pra cardápio pronto? Sem problema. Só não deixa o bumbum acordar e a barriga encher no lugar dele.',
    text: 'Metade do que parece “saudável” vai direto pra barriga e nada pro bumbum. O Mercado do Bumbum é o atalho: a lista do que ENCHE, a lista do que ESTUFA e o carrinho pronto pra marcar no celular. Cinco minutos no mercado e a semana inteira resolvida.',
    itens: ['O que ENCHE o bumbum, grupo por grupo', 'O que vai direto pra BARRIGA (corta hoje)', 'Regra do prato pela mão', 'Lista de compras pra marcar no celular, no corredor do mercado'],
    cta: 'QUERO O MEU MERCADO →',
  },
  barriga: {
    title: 'Barriga de Biquíni', ico: '🔥',
    shout: 'SEU BUMBUM ACORDOU. AGORA É A BARRIGA QUE TE FAZ PEGAR A CANGA.',
    parabens: 'Você fez o que quase ninguém faz: 21 dias sem desistir. O bumbum acordou.',
    text: 'Aí você se olha de biquíni e o olho vai direto pra barriga estufada. E boa parte dela nem é gordura: é inchaço. O Barriga de Biquíni são 14 dias de hábitos simples e uma respiração de 2 minutos, na cama, logo depois do seu ritual. Pra você tirar a canga e deixar o corpo aparecer inteiro.',
    itens: ['Protocolo de 14 dias com checklist diário', 'A respiração que desincha (2 minutos, na cama)', 'O que ESTUFA × o que DESINCHA', 'Cardápio anti-inchaço de 3 dias', 'Nova aba no seu app, na hora'],
    cta: 'QUERO TIRAR A CANGA →',
  },
  cha: {
    title: 'Shot Ativa Bumbum', ico: '🍵',
    shout: 'O SHOT DA MANHÃ QUE TIRA A BARRIGA DO CAMINHO DO BUMBUM.',
    parabens: 'Você já cuida do bumbum. Falta cuidar do que estufa por cima dele.',
    text: 'Aquele inchaço de fim de dia. O botão da calça aberto escondido. A barriga que acorda lisa e dorme estufada. O Shot Ativa Bumbum é um chá morno, sem açúcar, de manhã, antes do ritual: 7 chás asiáticos que você acha no mercado e uma agenda de 21 dias pronta, pra você só seguir.',
    itens: ['7 chás de mercado, com o jeito certo de fazer cada um', 'Agenda de 21 dias pronta: o que tomar em cada dia', '6 boosters pro shot render mais (água morna com limão, gengibre…)', 'Checklist no app, do lado do ritual'],
    cta: 'QUERO O MEU SHOT →',
  },
};
