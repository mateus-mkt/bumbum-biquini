/* Conteúdo dos 3 bônus — escrito direto na dor. (Revise antes de ir pro ar.) */

export const SAFETY = 'Sentiu dor na lombar, no quadril ou no joelho? Pare e procure um profissional.';

export const BONUS = {
  pose: {
    title: 'Pose de Biquíni',
    hook: 'Enquanto o seu bumbum acorda, ninguém precisa ver ele achatado. 5 jeitos de ficar em pé e sentar que valorizam o bumbum NA HORA, na praia e na foto.',
    items: [
      { t: '1. De lado, peso na perna de trás', how: 'Vire meio de lado (uns 45°). Jogue o peso do corpo na perna de trás e dobre de leve o joelho da frente. O quadril vai pra trás e o bumbum ganha curva.', err: 'O erro que achata: ficar de frente, com o peso dividido nos dois pés.' },
      { t: '2. Ponta do pé da frente', how: 'Apoie só a ponta do pé da frente no chão, com o calcanhar levantado. A perna alonga e o bumbum empina sozinho.', err: 'O erro que achata: pé chapado no chão e perna reta.' },
      { t: '3. Joelho cruzado', how: 'Em pé, cruze um joelho na frente do outro e gire o tronco de leve pra câmera. Cintura fina, quadril marcado.', err: 'O erro que achata: pernas abertas e esticadas, “em posição de sentido”.' },
      { t: '4. Sentada na canga', how: 'Sente de lado, apoiada num lado do quadril, com as duas pernas dobradas pro mesmo lado e uma mão apoiada atrás.', err: 'O erro que achata: sentar reta com as pernas esticadas. O bumbum espalha e some.' },
      { t: '5. A foto de costas que você nunca mais vai apagar', how: 'Afaste um pé do outro, peso numa perna só, olhe por cima do ombro. Peça pra pessoa fotografar na ALTURA DO QUADRIL.', err: 'O erro que achata: câmera de cima pra baixo. Encurta e achata tudo.' },
    ],
    tip: 'Truque final: 2 segundos antes do clique, aperte o bumbum. Ninguém vê. A foto vê.',
  },
  rua: {
    title: 'Bumbum na Rua',
    hook: 'Seu bumbum passou anos desligado. Esses 3 gatilhos do dia a dia fazem ele trabalhar sem 1 minuto extra, no meio de todo mundo, sem ninguém perceber.',
    items: [
      { t: '1. Escada', how: 'Apoie o pé INTEIRO no degrau, calcanhar incluso, e suba empurrando pelo calcanhar. Aperte o bumbum quando a perna esticar. Cada lance de escada vale 1 série.', err: 'Sentiu só a coxa? Você está subindo na ponta do pé. Volta pro calcanhar.' },
      { t: '2. Fila', how: 'Em pé na fila do mercado, do banco, do ônibus: aperte o bumbum por 5 segundos, solte por 5. Faça 10 vezes.', err: 'Não prenda a respiração e não trave o joelho.' },
      { t: '3. Pia', how: 'Lavando a louça ou escovando os dentes: leve uma perna um pouco pra trás, joelho esticado, e aperte o bumbum por 3 segundos. 10 vezes de cada lado.', err: 'O tronco fica reto. Quem levanta a perna é o bumbum, não a lombar.' },
    ],
    tip: 'Regra de ouro: se você não sente o BUMBUM, a coxa está roubando o trabalho dele de novo. Devagar e apertando.',
  },
  certo: {
    title: 'Biquíni Certo',
    hook: 'Não é o seu bumbum que está errado. Muitas vezes é o biquíni. Ache o seu formato e veja o que valoriza e o que achata.',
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
    title: 'Acelerador Bumbum Cheio',
    shout: 'O RITUAL ACORDA. O PRATO ENCHE.',
    text: 'Seu bumbum está acordando. Mas sem o que pôr no prato, ele fica acordado… e vazio. E se você come mais “pra dar volume”, quem enche é a barriga. O Acelerador te dá o cardápio pronto de 21 dias e a lista de compras pra o bumbum encher, sem engordar a barriga.',
    cta: 'QUERO MEU BUMBUM CHEIO →',
  },
  lista: {
    title: 'Lista Bumbum Cheio',
    shout: 'SÓ A LISTA DO QUE PÔR NO PRATO.',
    text: 'O essencial do Acelerador, sem o cardápio pronto: o que pôr no prato pra o bumbum encher e o que cortar porque vai direto pra barriga.',
    cta: 'QUERO A LISTA →',
  },
  barriga: {
    title: 'Barriga de Biquíni',
    shout: 'SEU BUMBUM ACORDOU. AGORA É A BARRIGA QUE NÃO TE DEIXA TIRAR A CANGA.',
    text: 'Você fez 21 dias. O bumbum acordou. Mas quando você olha no espelho de biquíni, o olho vai direto pra barriga estufada. O Barriga de Biquíni é o próximo passo: desinchar a barriga pra você tirar a canga de vez.',
    cta: 'QUERO DESINCHAR MINHA BARRIGA →',
  },
};
