# Prompts de imagens (Gemini) — identidade Efeito Biquíni

> 14/12: o produto do upsell virou **Bumbum Sob Medida** e o Mercado do Bumbum saiu de venda. As capas 1 e 2 e a do Kit abaixo estão SUBSTITUÍDAS: use `docs/prompts-imagens-v4.md` (também tem fotos de receitas e chás).

Gerar a arte SEM texto; o título é colocado depois com `scripts/capa.py` (Montserrat). Pedir PNG 2048x2048.

### BLOCO BASE (cole no começo de TODOS)
```
Crie uma ilustração quadrada 1:1, 2048x2048 px, em estilo de animação 3D premium (acabamento tipo Pixar/Disney), luz quente e suave de fim de tarde, materiais macios, cores saturadas porém elegantes, alto detalhe, foco nítido no elemento central.
Paleta da marca (use apenas estas famílias de cor): azul-marinho #1F3A4D, terracota #C4664A, creme #F5EFE7, verde-folha, detalhes em amarelo-dourado #FFD54A.
Composição: um único elemento principal grande e centralizado, ocupando cerca de 60% da imagem, com margem de respiro em todas as bordas. Deixe o terço inferior da imagem LIVRE e com fundo liso e mais escuro/limpo, porque vou escrever o título ali depois.
REGRAS: NENHUM texto, letra, número, logotipo ou marca d'água na imagem. Sem mãos deformadas. Nada de pele exposta além de roupa esportiva comum. Nada de corpo feminino em destaque sexualizado. Visual leve, acolhedor, feminino e premium, não "fitness agressivo".
```

### 1) Acelerador Bumbum Cheio — `capa-acelerador-v3`
```
[BLOCO BASE] +
Elemento principal: um prato fundo redondo branco visto de cima em 45 graus, montado com a "regra do prato": metade de folhas e legumes coloridos, um quarto de proteína (frango grelhado e ovo cozido), um quarto de carboidrato (arroz e batata-doce), com abacate fatiado e um fio de azeite. Vapor suave subindo. Ao lado, um talher dourado discreto.
Fundo: degradê azul-marinho #1F3A4D (topo) para azul-marinho mais escuro (base), com um brilho circular quente atrás do prato, bokeh de cozinha clara ao fundo. Poucas folhas e grãos espalhados ao redor.
Sensação: nutrição que "enche" o bumbum, abundância saudável.
```

### 2) Lista Bumbum Cheio — `capa-lista-v3`
```
[BLOCO BASE] +
Elemento principal: uma sacola de papel kraft de mercado, aberta, transbordando alimentos 3D: abacate, banana, ovos, batata-doce, folhas verdes, tomate, aveia, iogurte, grão-de-bico. Na frente da sacola, uma prancheta/lista de compras 3D com linhas e vários "checks" verdes (sem nenhum texto legível, apenas riscos e ícones de check).
Fundo: degradê verde-folha escuro (base) para verde mais vivo (topo), brilho quente atrás da sacola, leve bokeh de feira.
Sensação: mercado sem esforço, tudo pronto, lista pronta.
```

### 3) Barriga de Biquíni — `capa-barriga-v3`
```
[BLOCO BASE] +
Elemento principal: uma personagem 3D feminina (mesmo universo do ritual: mulher brasileira, pele morena clara, cabelo castanho preso em rabo de cavalo, sorriso tranquilo) deitada de costas em um tapete de yoga creme, joelhos dobrados e pés no chão, mãos suavemente sobre o abdômen em um movimento de respiração e controle de core. Roupa esportiva azul-marinho de top e legging, SEM barriga exposta. Uma pequena chama estilizada dourada brilha suavemente ao lado do tapete como símbolo de "ativação".
Fundo: degradê terracota #C4664A, quarto claro com luz de janela ao fundo, bokeh suave.
Sensação: leveza, conforto, rotina curta e gostosa.
```

### 4) Chás Asiáticos · Shot Ativa Bumbum — `capa-cha-v3` (também Cakto)
```
[BLOCO BASE] +
Elemento principal: um bule de cerâmica creme com detalhes azul-marinho e uma xícara pequena sem alça de chá verde fumegante em primeiro plano. Ao redor, em arranjo harmônico, os 7 ingredientes em 3D: flor de hibisco vermelha, cavalinha (hastes verdes), folhas de chá verde, flor de dente-de-leão amarela, rodela de limão com raiz de gengibre, sementes de erva-doce, ramo de carqueja. Vapor suave em espiral subindo da xícara.
Fundo: degradê verde-azulado profundo (teal) #1F5F66 para azul-marinho, luz quente lateral, bokeh sutil.
Sensação: ritual de chás, calma, bem-estar, bonito de postar.
```

### 5) Combo Efeito Biquíni Completo — `capa-combo-v3` (também Cakto)
```
[BLOCO BASE] +
Elemento principal: um "kit" 3D empilhado como presente, no centro: um prato com a regra do prato, uma sacola kraft com alimentos, uma xícara de chá fumegante e um tapete de yoga creme enrolado, tudo amarrado por uma grande fita amarelo-dourado #FFD54A com laço. Pequenas estrelinhas/brilhos dourados ao redor transmitem "tudo incluso".
Fundo: degradê diagonal azul-marinho #1F3A4D (canto superior) para terracota #C4664A (canto inferior), brilho quente atrás do kit.
Sensação: pacote completo, melhor valor, presente.
```

### 6) (Opcional) Avatar do chat — `chat-avatar`
```
Retrato 3D estilo Pixar, 1:1, 1024x1024: mulher brasileira de uns 30 anos, pele morena clara, cabelo castanho em rabo de cavalo, sorriso acolhedor, olhando para a câmera, usando um top esportivo azul-marinho. Fundo liso terracota #C4664A com leve degradê. Enquadramento do busto para cima, rosto centralizado, margem generosa (será cortado em círculo). Sem texto, sem logotipo.
```

### Dicas de uso no Gemini
- Gerar as 4 variações de cada e escolher a que tiver o elemento mais legível miniaturizado (reduza a 100 px para testar).
- Se vier texto ou letra na imagem: responder "refaça sem nenhum texto ou letra".
- Para manter a mesma personagem do ritual, anexar `site/assets/img/ritual/capa.webp` como referência no prompt 3 e 6 e escrever "mesma personagem da imagem de referência".
- Peça PNG em 2048×2048 e me envie os arquivos.

---

# Banners de checkout (Cakto) e capas dos bônus do ritual

Referência de layout dos banners: o banner atual do checkout do Efeito Biquíni (1600×627, pôr do sol de praia, selo azul-marinho à esquerda, etiqueta laranja com o preço à direita, pílula azul-marinho, 3 checks verdes). Anexe esse banner como referência em cada prompt. A Cakto mostra o banner com ~749 px no desktop e ~340 px no celular: textos e preço precisam ler bem pequenos.

## BLOCO BASE DOS BANNERS (cole antes de cada um)
```
Crie um banner horizontal de checkout 1600x627 px (proporção ~2,55:1), no MESMO layout e estilo do banner de referência anexado (Efeito Biquíni): fundo de pôr do sol de praia em degradê pêssego/creme com palmeira desfocada no canto superior esquerdo e mar ao fundo; à ESQUERDA um selo/escudo azul-marinho #1F3A4D com borda dourada, faixa/fita terracota #C4664A cruzando o selo e um ícone 3D do produto dentro; à DIREITA: linha pequena de título em azul-marinho em CAIXA ALTA, depois a linha "DE R$ X" riscada por um traço terracota (só quando eu informar), depois "POR APENAS" em azul-marinho extra-bold ao lado de uma GRANDE etiqueta inclinada terracota/laranja com o preço em branco, enorme; abaixo uma pílula azul-marinho com texto creme; na base 3 itens com ícone de check verde.
Tipografia: sans-serif extra-bold, limpa e muito legível (estilo Montserrat). Preço gigante (ocupa ~35% da largura). Todos os textos devem ficar legíveis quando o banner for reduzido a 340 px de largura.
TEXTOS: escreva EXATAMENTE os textos que eu informar, com acentos corretos em português do Brasil, sem inventar nenhum outro texto, número, selo ou logotipo. Paleta: azul-marinho #1F3A4D, terracota #C4664A, creme #F5EFE7, verde dos checks, amarelo #FFD54A só em faíscas.
```

### Banner 1 — Acelerador Bumbum Cheio (checkout R$ 67)
```
[BLOCO BASE DOS BANNERS] +
Ícone 3D dentro do selo: prato com a regra do prato. Fita do selo: "BUMBUM CHEIO". Texto grande do selo: "OFERTA ESPECIAL".
Título (azul-marinho): "ACELERADOR BUMBUM CHEIO · APP"
Linha riscada: "DE R$ 247,00"
"POR APENAS" + etiqueta: "R$ 67"
Pílula: "Pagamento único, sem mensalidade"
Checks: "Acesso na hora no seu e-mail" · "Cardápio de 21 dias + 10 receitas" · "Garantia de 7 dias"
```

### Banner 2 — Lista Bumbum Cheio (R$ 47)
```
[BLOCO BASE DOS BANNERS] +
Ícone 3D dentro do selo: sacola kraft de mercado com alimentos. Fita do selo: "LISTA PRONTA". Texto grande do selo: "OFERTA ESPECIAL".
Título (azul-marinho): "LISTA BUMBUM CHEIO · APP"
SEM linha "DE ... riscada" (remova esse elemento e use o espaço para aumentar o preço).
"POR APENAS" + etiqueta: "R$ 47"
Pílula: "Pagamento único, sem mensalidade"
Checks: "Acesso na hora no seu e-mail" · "Lista pronta pro mercado" · "Garantia de 7 dias"
```

### Banner 3 — Barriga de Biquíni (R$ 47)
```
[BLOCO BASE DOS BANNERS] +
Ícone 3D dentro do selo: chama dourada sobre um tapete de yoga creme. Fita do selo: "14 DIAS". Texto grande do selo: "OFERTA ESPECIAL".
Título (azul-marinho): "BARRIGA DE BIQUÍNI · PROTOCOLO DE 14 DIAS"
SEM linha "DE ... riscada" (remova esse elemento e use o espaço para aumentar o preço).
"POR APENAS" + etiqueta: "R$ 47"
Pílula: "Pagamento único, sem mensalidade"
Checks: "Acesso na hora no seu e-mail" · "Rotina curta no tapete" · "Garantia de 7 dias"
```

### Banner 4 — Chás Asiáticos · Shot Ativa Bumbum (R$ 14,90)
```
[BLOCO BASE DOS BANNERS] +
Ícone 3D dentro do selo: xícara de chá fumegante com folhas e flor de hibisco. Fita do selo: "7 CHÁS". Texto grande do selo: "OFERTA ESPECIAL".
Título (azul-marinho): "CHÁS ASIÁTICOS · SHOT ATIVA BUMBUM"
SEM linha "DE ... riscada" (remova esse elemento e use o espaço para aumentar o preço).
"POR APENAS" + etiqueta: "R$ 14,90"
Pílula: "Pagamento único, sem mensalidade"
Checks: "Acesso na hora no seu e-mail" · "Agenda de 21 dias" · "Garantia de 7 dias"
```

### Banner 5 — Combo Efeito Biquíni Completo (R$ 97)
```
[BLOCO BASE DOS BANNERS] +
Ícone 3D dentro do selo: kit de presente com fita dourada (prato, sacola, xícara e tapete de yoga). Fita do selo: "TUDO INCLUSO". Texto grande do selo: "OFERTA ESPECIAL".
Título (azul-marinho): "COMBO EFEITO BIQUÍNI COMPLETO · APP"
Linha riscada: "DE R$ 175,90"
"POR APENAS" + etiqueta: "R$ 97"
Pílula: "Economize R$ 78,90 · pagamento único"
Checks: "4 protocolos num pagamento só" · "Libera tudo no app na hora" · "Garantia de 7 dias"
```

## Capas dos 3 bônus do ritual (1:1, usadas nos cartões do app e na página de oferta)
Mesmo BLOCO BASE das capas de produto (3D, sem texto, terço inferior livre). Pode gerar de uma vez (grade 3 colunas) ou uma a uma. Mantenha o elemento central com margem de ~12% (a página de oferta recorta em 4:3).

### Bônus 1 — Pose de Biquíni (`capa-pose`)
```
[BLOCO BASE DAS CAPAS] +
Elemento principal: a mesma personagem 3D da imagem de referência (mulher brasileira, pele morena clara, cabelo castanho em rabo de cavalo) em pé na praia ao pôr do sol, de lado (3/4), peso na perna de trás, mão na cintura, olhando por cima do ombro com um sorriso leve; maiô/duas peças terracota elegante com canga creme amarrada na cintura. Pose de revista, enquadrada do joelho para cima, sem foco no corpo. Dois pequenos colchetes de enquadramento de câmera dourados nos cantos, como foto.
Fundo: degradê amarelo-dourado #FFD54A para terracota #C4664A, mar desfocado e sol baixo.
```

### Bônus 2 — Bumbum na Rua (`capa-rua`)
```
[BLOCO BASE DAS CAPAS] +
Elemento principal: a mesma personagem 3D da referência subindo uma escada de rua de cidade, um pé inteiro apoiado no degrau, sacola de compras em uma mão, expressão tranquila; roupa casual: calça jeans clara, tênis branco, camiseta azul-marinho. Três pequenos brilhos dourados no ritmo dos degraus (símbolo de ativação).
Fundo: degradê azul-petróleo #1F5F66 para azul-marinho #1F3A4D, fachadas desfocadas de rua ensolarada.
```

### Bônus 3 — Biquíni Certo (`capa-certo`)
```
[BLOCO BASE DAS CAPAS] +
Elemento principal: composição em vista de cima (flat lay) de 3 conjuntos de biquíni de cortes diferentes (cintura alta, asa-delta, franzido atrás) em terracota, azul-marinho e creme, dispostos em leque sobre areia clara, com uma fita métrica enrolada, um óculos de sol e uma concha pequena ao lado. SEM pessoa.
Fundo: areia/creme #F5EFE7 com sombra suave e luz quente de fim de tarde; um brilho dourado discreto.
```

Dicas: se o Gemini errar uma letra do banner, diga "refaça o banner idêntico, só corrigindo o texto X para Y". Me mande os arquivos: eu conferi preço/acentos, ajusto o que precisar e subo no checkout de cada produto.

---

# Imagens do CONTEÚDO dos bônus (uma prancha por bônus)

Diferente das capas (1 elemento só): aqui cada prompt gera **uma prancha** com todos os itens do bônus (as 5 poses, os 3 gatilhos, os cortes de biquíni), para usar dentro das telas dos bônus no app. Anexe `site/assets/img/ritual/capa.webp` como referência da personagem ("mesma personagem da imagem de referência").
Se o Gemini errar números ou desenhar letras, peça: "refaça idêntico, sem nenhum texto". Os números em círculo são opcionais: tire a frase se ele errar. Peça também as poses uma a uma (1:1) se quiser recortar cada uma.

## BLOCO BASE DAS PRANCHAS (cole antes de cada um)
```
Ilustração em animação 3D premium (acabamento tipo Pixar/Disney), luz quente e suave de fim de tarde, cores saturadas porém elegantes, alto detalhe. Paleta da marca: azul-marinho #1F3A4D, terracota #C4664A, creme #F5EFE7, verde-folha, detalhes dourados #FFD54A.
Prancha organizada em grade, células de bordas arredondadas com fundo creme e sombra suave, cada célula com margem de respiro e UM único elemento claro. Visual leve, acolhedor, feminino e premium.
REGRAS: nenhum texto, letra, logotipo ou marca d'água (exceto o que eu pedir). Personagem sempre vestida de forma comum e elegante, enquadramento respeitoso, proporções estilizadas de animação, sem foco sexualizado. Sem mãos ou pés deformados.
```

## Bônus 1 — Pose de Biquíni: as 5 poses (`pose-prancha`, 2048×2048 ou 3:2)
```
[BLOCO BASE DAS PRANCHAS] +
Prancha 3 colunas x 2 linhas (5 células + a 6ª, em destaque, com uma câmera de celular 3D dourada e um coração). A MESMA personagem da imagem de referência (mulher brasileira, pele morena clara, cabelo castanho em rabo de cavalo) na praia ao pôr do sol, de biquíni terracota com canga creme na cintura, uma pose por célula, corpo inteiro:
1) De lado a 45 graus, peso na perna de trás, joelho da frente levemente dobrado, quadril para trás.
2) Em pé, apoiada só na PONTA do pé da frente, calcanhar levantado, perna alongada.
3) Em pé com um joelho cruzado na frente do outro, tronco girado para a câmera.
4) Sentada na canga, de lado, apoiada em um quadril, as duas pernas dobradas para o mesmo lado, uma mão apoiada atrás.
5) DE COSTAS, pés afastados, peso em uma perna, olhando por cima do ombro, com uma pessoa fotografando ao fundo na altura do quadril.
Em cada célula um pequeno círculo terracota com o número da pose (1 a 5), único texto permitido. Fundo de cada célula: pôr do sol de praia desfocado em degradê pêssego/dourado.
```

## Bônus 2 — Bumbum na Rua: os 3 gatilhos (`rua-prancha`, 3 colunas, 3:2)
```
[BLOCO BASE DAS PRANCHAS] +
Prancha em 3 colunas, uma por gatilho, a MESMA personagem da referência com roupa casual (calça jeans clara, tênis branco, camiseta azul-marinho), expressão tranquila, ninguém ao redor percebendo nada:
1) ESCADA: subindo uma escada de rua, o pé INTEIRO apoiado no degrau (calcanhar incluso), sacola de compras na mão; pequenas faíscas douradas no bumbum e uma seta terracota apontando para o calcanhar.
2) FILA: em pé na fila de um mercado, com o carrinho, olhando o celular; um brilho dourado suave e discreto no bumbum e um relógio 3D marcando 5 segundos.
3) PIA: na cozinha, lavando louça, uma perna levemente estendida para trás com o joelho esticado, tronco reto; brilho dourado no bumbum e um relógio marcando 3 segundos.
Em cada célula o número (1, 2, 3) em círculo terracota, único texto permitido. Fundos: escada de rua ensolarada, corredor de mercado desfocado, cozinha clara.
```

## Bônus 3 — Biquíni Certo: o que levanta × o que achata (`certo-prancha`, 3:2)
```
[BLOCO BASE DAS PRANCHAS] +
Sem pessoa: peças de biquíni 3D em vista de cima (flat lay) sobre areia clara com sombra suave, dividida em duas metades.
Metade ESQUERDA (fundo creme, selo redondo vermelho-queimado com um X): o que ACHATA — calcinha preta lisa, bem baixa e esticada; sunquíni reto; hot pant reta na lateral; tecido liso e escuro.
Metade DIREITA (fundo areia dourada, selo redondo verde com um check): o que LEVANTA — calcinha de cintura alta com FRANZIDO atrás em terracota; corte cavado asa-delta (high-leg) em creme; laterais finas de amarrar em azul-marinho; calcinha com babado/laço atrás e estampa grande de cor viva; um tecido canelado e um de crochê ao lado. No centro da divisão, uma fita métrica 3D dourada. Detalhes: uma concha, um óculos de sol e uma folha de palmeira.
Único texto permitido: nenhum (use só os ícones de X e check).
```

Observações: as pranchas são para dentro do app (telas dos bônus); as capas 1:1 dos bônus continuam as de cima. Quando você mandar os arquivos, eu recorto cada célula, otimizo em webp e coloco nas telas.


---

# Banners de checkout v2 (nomes novos + copy de venda)

Os banners da seção acima têm os nomes antigos desenhados (Lista Bumbum Cheio, Chás Asiáticos, Combo, Acelerador) e o selo genérico "OFERTA ESPECIAL". Estes substituem os banners 1 a 5 (o do Efeito Biquíni, o front, não muda). Mesmo BLOCO BASE DOS BANNERS de cima, anexando o banner atual do Efeito Biquíni como referência de layout. Preços: os de hoje na Cakto. Sem "DE R$" onde não existe preço de referência real.

### Banner 1 — Prato Que Empina (R$ 67)
```
[BLOCO BASE DOS BANNERS] +
Ícone 3D dentro do selo: prato fundo com a regra do prato (folhas, proteína, arroz e batata-doce) e vapor. Fita do selo: "21 DIAS PRONTOS". Texto grande do selo: "84 REFEIÇÕES".
Título (azul-marinho): "PRATO QUE EMPINA · O CARDÁPIO DO BUMBUM CHEIO"
SEM linha "DE ... riscada" (remova esse elemento e use o espaço para aumentar o preço).
"POR APENAS" + etiqueta: "R$ 67"
Pílula: "Pagamento único, sem mensalidade"
Checks: "Acesso na hora no seu e-mail" · "84 refeições + 10 receitas de presente" · "Garantia de 7 dias"
```

### Banner 2 — Mercado do Bumbum (R$ 47)
```
[BLOCO BASE DOS BANNERS] +
Ícone 3D dentro do selo: carrinho de mercado cheio de abacate, ovos, batata-doce e folhas, com uma lista de compras com checks verdes. Fita do selo: "LISTA PRONTA". Texto grande do selo: "O QUE ENCHE".
Título (azul-marinho): "MERCADO DO BUMBUM · A LISTA PRONTA DO MERCADO"
SEM linha "DE ... riscada" (remova esse elemento e use o espaço para aumentar o preço).
"POR APENAS" + etiqueta: "R$ 47"
Pílula: "Pagamento único, sem mensalidade"
Checks: "Acesso na hora no seu e-mail" · "O que enche × o que vai pra barriga" · "Garantia de 7 dias"
```

### Banner 3 — Barriga de Biquíni (R$ 47)
```
[BLOCO BASE DOS BANNERS] +
Ícone 3D dentro do selo: chama dourada sobre um tapete de yoga creme. Fita do selo: "14 DIAS". Texto grande do selo: "TIRE A CANGA".
Título (azul-marinho): "BARRIGA DE BIQUÍNI · 14 DIAS PRA TIRAR A CANGA"
SEM linha "DE ... riscada" (remova esse elemento e use o espaço para aumentar o preço).
"POR APENAS" + etiqueta: "R$ 47"
Pílula: "Pagamento único, sem mensalidade"
Checks: "Acesso na hora no seu e-mail" · "Respiração de 2 minutos, na cama" · "Garantia de 7 dias"
```

### Banner 4 — Shot Ativa Bumbum (R$ 14,90)
```
[BLOCO BASE DOS BANNERS] +
Ícone 3D dentro do selo: xícara de chá fumegante com folhas e flor de hibisco. Fita do selo: "7 CHÁS". Texto grande do selo: "SHOT DA MANHÃ".
Título (azul-marinho): "SHOT ATIVA BUMBUM · 7 CHÁS ASIÁTICOS"
SEM linha "DE ... riscada" (remova esse elemento e use o espaço para aumentar o preço).
"POR APENAS" + etiqueta: "R$ 14,90"
Pílula: "Pagamento único, sem mensalidade"
Checks: "Acesso na hora no seu e-mail" · "Agenda pronta de 21 dias" · "Garantia de 7 dias"
```

### Banner 5 — Kit Biquíni Completo (R$ 97)
```
[BLOCO BASE DOS BANNERS] +
Ícone 3D dentro do selo: kit de presente com fita dourada (prato, sacola de mercado, xícara de chá e tapete de yoga). Fita do selo: "TUDO INCLUSO". Texto grande do selo: "PAGUE 1 VEZ".
Título (azul-marinho): "KIT BIQUÍNI COMPLETO · O CORPO TODO DE UMA VEZ"
Linha riscada: "DE R$ 175,90"
"POR APENAS" + etiqueta: "R$ 97"
Pílula: "Você economiza R$ 78,90 · pagamento único"
Checks: "4 programas, 1 pagamento só" · "Libera tudo no app na hora" · "Garantia de 7 dias"
```

Quando mandar os arquivos (1600×627), eu confiro preço e acentos, ajusto e subo no checkout de cada produto. Se o Gemini errar uma letra: "refaça o banner idêntico, só corrigindo o texto X para Y".

---

# Banner do checkout do front a R$ 47 (teste de preço 37 × 47, 23/12)

Mesmo banner do de R$ 37 (`site/assets/img/checkout/banner-front-37.jpg`), anexado como referência; muda só o preço.
Arquivo final: `site/assets/img/checkout/banner-front-47.jpg` (gerado pelo dono, recortado para 1600×627). Vai no "Checkout R$ 47"
da Cakto (só a oferta `z3eh8ft`), no celular e no computador.

```
Crie um banner horizontal de checkout 1600x627 px (proporção ~2,55:1), IDÊNTICO em layout, estilo, cores, fundo e selo ao banner de referência anexado (Efeito Biquíni). Mude SÓ os textos indicados abaixo.
Fundo: pôr do sol de praia em degradê pêssego/creme, palmeira desfocada no canto superior esquerdo, mar e areia ao fundo.
À ESQUERDA, o mesmo selo/escudo azul-marinho #1F3A4D com borda dourada: ícone 3D de biquíni laranja com ondas azuis e faíscas amarelas; fita terracota #C4664A cruzando o selo, escrito "PRONTA PRO BIQUÍNI"; texto grande em creme embaixo: "OFERTA ESPECIAL".
À DIREITA, de cima para baixo:
1. Título pequeno em azul-marinho, CAIXA ALTA: "OFERTA DE LANÇAMENTO • EFEITO BIQUÍNI • APP"
2. Linha grande preta em itálico extra-bold, riscada por um traço terracota: "DE R$ 245,00"
3. "POR APENAS" em azul-marinho extra-bold, em duas linhas, ao lado de uma GRANDE etiqueta inclinada terracota/laranja com faíscas amarelas, com o texto em branco, enorme: "11x5,24"
4. Pílula azul-marinho com texto creme: "Pagamento único de R$ 47,00, sem mensalidade"
5. Na base, 3 itens com ícone de check verde, cada um em duas linhas: "Acesso na hora no seu e-mail" · "Mais de 4.000 alunas" · "Garantia de 7 dias"
Tipografia: sans-serif extra-bold, limpa e muito legível (estilo Montserrat). O preço "11x5,24" ocupa ~35% da largura. Todos os textos precisam ficar legíveis com o banner reduzido a 340 px de largura (celular).
TEXTOS: escreva EXATAMENTE os textos acima, com acentos corretos em português do Brasil. Não invente nenhum outro texto, número, selo ou logotipo. Paleta: azul-marinho #1F3A4D, terracota #C4664A, creme #F5EFE7, verde dos checks, amarelo #FFD54A só nas faíscas.
```
