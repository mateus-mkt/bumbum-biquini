/* LUPA DO MOVIMENTO + TIRA-DÚVIDAS — os 6 clipes do ritual em câmera lenta, com a marca de "onde sentir".
   Conteúdo educativo sobre a execução dos movimentos que já existem no ritual (nada de exercício novo).
   x/y = posição (em %) da marca sobre o vídeo; ajustada olhando os quadros dos clipes. REVISAR (PENDENCIAS #38). */

export const LUPA = [
  { clip: 'costas', nome: 'Acorda o bumbum', x: 61, y: 52, sente: 'Dos dois lados do bumbum, endurecendo debaixo da mão.', erro: 'Apertar a barriga e a coxa junto, ou prender o ar.', certo: 'Só o bumbum aperta. Barriga e coxa soltas, respiração normal.', dica: 'Coloque as mãos no bumbum: ele tem que endurecer debaixo delas.' },
  { clip: 'ponte', nome: 'Ponte na cama', x: 62, y: 46, sente: 'No bumbum, bem no alto, quando o quadril sobe. Um pouco no fundo da coxa.', erro: 'Subir empurrando pela ponta do pé e sentir só a coxa da frente, ou arquear a lombar.', certo: 'Empurra a cama pelos calcanhares, sobe até formar uma rampa do ombro ao joelho e aperta lá em cima.', dica: 'Sentiu na coxa da frente? Afaste um pouco os pés do bumbum.' },
  { clip: 'segura', nome: 'Ponte segurando', x: 59, y: 40, sente: 'Um calor no bumbum depois de alguns segundos segurando.', erro: 'Deixar o quadril cair e voltar a sentir a coxa.', certo: 'Quadril alto, bumbum apertado, respirando. Se cair, desça 2 segundos e suba de novo.', dica: 'Aperte como se fosse segurar uma moeda entre o bumbum.' },
  { clip: 'concha', nome: 'Concha', x: 61, y: 50, sente: 'Na lateral do bumbum, na parte de cima do quadril.', erro: 'Girar o quadril para trás junto com o joelho.', certo: 'Os pés ficam colados, o quadril parado e só o joelho de cima abre.', dica: 'Mão no bumbum de cima: ele tem que endurecer quando o joelho abre.' },
  { clip: 'abducao', nome: 'Perna pro alto', x: 57, y: 50, sente: 'Na lateral do bumbum, e um pouco na parte de fora do quadril.', erro: 'Balançar o corpo para subir a perna mais alto, ou virar a ponta do pé para cima.', certo: 'Perna esticada, ponta do pé para frente, sobe até a altura do quadril e desce devagar.', dica: 'Devagar vale mais que alto.' },
  { clip: 'marcha', nome: 'Ponte marchando', x: 57, y: 44, sente: 'No bumbum do lado que fica apoiado, trabalhando para o quadril não cair.', erro: 'O quadril cair ou girar de lado quando um pé sai da cama.', certo: 'Tira o pé só um pouquinho. Quadril reto e alto é o que importa.', dica: 'Prefira tirar pouco o pé a perder o quadril reto.' },
];

export const VELOCIDADES = [[0.25, '0,25×'], [0.5, '0,5×'], [1, '1×']];

/* Tira-dúvidas pesquisável. t = tema. Respostas gerais de execução; dor forte ou persistente = procurar profissional. */
export const DUVIDAS = [
  { t: 'sentir', q: 'Sinto só na coxa. E agora?', a: 'É o aviso mais comum. Afaste um pouco mais os pés do bumbum, empurre pelos calcanhares (não pela ponta do pé) e aperte o bumbum ANTES de subir. Na dúvida, volte para o primeiro movimento e sinta o bumbum endurecer com a mão.' },
  { t: 'sentir', q: 'Não sinto nada no bumbum.', a: 'Normal no começo, principalmente para quem passa o dia sentada. Faça mais devagar, com a mão no bumbum, e pense em apertar antes de mexer. Costuma melhorar em poucos dias de prática.' },
  { t: 'sentir', q: 'Sinto na lombar. O que faço?', a: 'Suba menos na ponte e aperte mais o bumbum lá em cima. Se o quadril sobe demais, a lombar arqueia. Se a dor persistir ou for forte, pare e procure um profissional de saúde.' },
  { t: 'sentir', q: 'Sinto na parte da frente da coxa.', a: 'Os pés estão perto demais do bumbum ou você empurra pela ponta do pé. Afaste os pés e empurre pelos calcanhares.' },
  { t: 'sentir', q: 'Sinto o fundo da coxa (atrás) cansar.', a: 'É comum: o fundo da coxa ajuda no movimento. Se vier cãibra, afaste um pouco os pés, faça mais devagar e hidrate-se.' },
  { t: 'sentir', q: 'Sinto o pescoço ou o ombro cansar.', a: 'Relaxe o pescoço no travesseiro, deixe os braços soltos ao lado do corpo e solte o ar. Não puxe a cabeça para frente.' },
  { t: 'sentir', q: 'Sinto o joelho incomodar.', a: 'Confira se o joelho está apontando para frente, sem cair para dentro, e se os pés estão na largura do quadril. Se o incômodo continuar, pare e converse com um profissional.' },
  { t: 'sentir', q: 'O que é "queimar" no bumbum? É normal?', a: 'Um calor ou cansaço muscular leve durante o movimento é esperado. Dor aguda, pontada ou formigamento não: nesse caso pare.' },
  { t: 'dor', q: 'Tive dor no dia seguinte. É normal?', a: 'Uma dor muscular leve e difusa 1 ou 2 dias depois de começar é comum. Dor forte, localizada ou que atrapalha o dia: pare e procure um profissional de saúde.' },
  { t: 'dor', q: 'Posso fazer se estou com dor nas costas?', a: 'Este app não é tratamento e não substitui orientação de profissional. Se você tem dor nas costas, converse com seu médico ou fisioterapeuta antes de fazer.' },
  { t: 'dor', q: 'Estou grávida ou no pós-parto. Posso fazer?', a: 'Só com liberação do seu médico. Este conteúdo é informativo e não foi feito para gestantes nem para o pós-parto recente.' },
  { t: 'dor', q: 'Tenho uma lesão ou cirurgia recente.', a: 'Converse com seu médico ou fisioterapeuta antes. Este conteúdo é informativo e não substitui orientação profissional.' },
  { t: 'rotina', q: 'Posso fazer à noite em vez de pela manhã?', a: 'Pode. O ritual foi pensado para antes de levantar, mas o melhor horário é o que você consegue repetir todo dia.' },
  { t: 'rotina', q: 'Esqueci um dia. Zerou tudo?', a: 'Não. Os seus escudos cobrem os dias perdidos. Volte no dia seguinte sem se cobrar e o programa continua do ponto em que parou.' },
  { t: 'rotina', q: 'Não tenho 7 minutos hoje.', a: 'Use o Ritual em Áudio de 3 minutos (aba Áudio). Ou a versão de 1 minuto (aba Constância) para não perder o hábito.' },
  { t: 'rotina', q: 'Posso fazer duas vezes no mesmo dia?', a: 'Dá para fazer, mas o app só marca um ritual por dia. Mais importante que repetir no dia é fazer todos os dias.' },
  { t: 'rotina', q: 'Posso fazer todos os dias?', a: 'O programa foi desenhado para os 21 dias seguidos. Se sentir cansaço excessivo ou desconforto, descanse um dia e volte.' },
  { t: 'rotina', q: 'Preciso de equipamento?', a: 'Não. Só você e a cama (ou um tapete).' },
  { t: 'rotina', q: 'Faço antes ou depois de comer?', a: 'Antes de levantar, de estômago tranquilo, é o ideal. Se fizer depois das refeições, espere um pouco.' },
  { t: 'rotina', q: 'Posso fazer na cama de molas ou colchão muito macio?', a: 'Pode, mas um colchão muito macio dificulta o apoio dos calcanhares. Se ficar instável, faça no tapete ou no chão.' },
  { t: 'tecnica', q: 'Quantas repetições são para cada movimento?', a: 'O app conduz por tempo, não por contagem. Siga o ritmo falado: ele é o mesmo todos os dias e muda de ritmo por semana (semana 1 acordar, semana 2 segurar, semana 3 descer devagar).' },
  { t: 'tecnica', q: 'Posso ir mais rápido para acabar logo?', a: 'Melhor não. A graça do ritual é sentir o bumbum trabalhar. Mais rápido costuma deixar só a coxa trabalhando.' },
  { t: 'tecnica', q: 'Preciso prender ou soltar o ar?', a: 'Nunca prenda o ar. Respire normalmente enquanto aperta.' },
  { t: 'tecnica', q: 'Como saber se estou apertando o músculo certo?', a: 'Coloque as mãos no bumbum e aperte: ele endurece debaixo da mão. É essa a sensação que você procura em todos os movimentos.' },
  { t: 'tecnica', q: 'Meu quadril cai na ponte segurando.', a: 'Aperte mais forte e suba de novo. Se precisar, desça 2 segundos e volte. É um sinal de que o bumbum está cansando, e é o ponto do exercício.' },
  { t: 'tecnica', q: 'Um lado fica mais fraco que o outro.', a: 'É muito comum. Os dois lados têm o mesmo tempo no ritual, e com a prática costumam se equilibrar.' },
  { t: 'tecnica', q: 'Posso aumentar a dificuldade?', a: 'O programa já aumenta pelo ritmo em cada semana. Mantenha os movimentos e o ritmo propostos.' },
  { t: 'tecnica', q: 'Por que a coxa trabalha mais que o bumbum no agachamento?', a: 'Quem passa muito tempo sentada tende a usar mais a coxa. O ritual treina você a perceber e acionar o bumbum primeiro.' },
  { t: 'app', q: 'Posso ver as fotos no meu e-mail ou em outro celular?', a: 'Não: as fotos do Diário ficam só neste aparelho, por privacidade. Se trocar de celular ou limpar os dados do navegador, elas se perdem. Por isso existe o botão de baixar.' },
  { t: 'app', q: 'Perdi as fotos do Diário.', a: 'Como ficam só no aparelho, não dá para recuperar. Baixe as suas fotos de tempos em tempos (botão "Baixar" no Diário).' },
  { t: 'app', q: 'O vídeo-resumo não funciona no meu celular.', a: 'Em alguns celulares o navegador não grava vídeo. Nesse caso o app gera uma imagem com as fotos lado a lado, que você pode baixar e compartilhar.' },
  { t: 'app', q: 'Como ativo o lembrete diário?', a: 'Na aba Meu plano, toque em "Pôr na minha agenda". Ele cria um evento diário no seu horário.' },
  { t: 'app', q: 'Como escolho outro horário?', a: 'Em Perfil > Meu perfil no app > Refazer, escolha o seu horário e refaça o lembrete.' },
  { t: 'app', q: 'O áudio parou quando bloqueei a tela.', a: 'Alguns celulares pausam o áudio ao bloquear. Deixe a tela ligada ou, no ajuste do navegador, permita áudio em segundo plano.' },
  { t: 'app', q: 'Quem pode ver as minhas fotos e medidas?', a: 'Só você, neste aparelho. Nada sobe para a internet. Compartilhar só acontece se você tocar em compartilhar.' },
];
export const TEMAS = [['todos', 'Todas'], ['sentir', 'Sentir o bumbum'], ['dor', 'Dor e cuidados'], ['rotina', 'Rotina'], ['tecnica', 'Técnica'], ['app', 'App e fotos']];
