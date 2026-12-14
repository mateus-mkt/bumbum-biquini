# Prompts de imagens (Gemini) — identidade Efeito Biquíni

Gerar a arte SEM texto; o título é colocado depois com `scripts/capa.py` (Montserrat). Pedir PNG 2048x2048.

### BLOCO BASE (cole no começo de TODOS)
```
Crie uma ilustração quadrada 1:1, 2048x2048 px, em estilo de animação 3D premium (acabamento tipo Pixar/Disney), luz quente e suave de fim de tarde, materiais macios, cores saturadas porém elegantes, alto detalhe, foco nítido no elemento central.
Paleta da marca (use apenas estas famílias de cor): azul-marinho #1F3A4D, terracota #C4664A, creme #F5EFE7, verde-folha, detalhes em amarelo-dourado #FFD54A.
Composição: um único elemento principal grande e centralizado, ocupando cerca de 60% da imagem, com margem de respiro em todas as bordas. Deixe o terço inferior da imagem LIVRE e com fundo liso e mais escuro/limpo, porque vou escrever o título ali depois.
REGRAS: NENHUM texto, letra, número, logotipo ou marca d'água na imagem. Sem mãos deformadas. Nada de pele exposta além de roupa esportiva comum. Nada de corpo feminino em destaque sexualizado. Visual leve, acolhedor, feminino e premium, não "fitness agressivo".
```

### 1) Acelerador Bumbum Cheio — `capa-acelerador-sq`
```
[BLOCO BASE] +
Elemento principal: um prato fundo redondo branco visto de cima em 45 graus, montado com a "regra do prato": metade de folhas e legumes coloridos, um quarto de proteína (frango grelhado e ovo cozido), um quarto de carboidrato (arroz e batata-doce), com abacate fatiado e um fio de azeite. Vapor suave subindo. Ao lado, um talher dourado discreto.
Fundo: degradê azul-marinho #1F3A4D (topo) para azul-marinho mais escuro (base), com um brilho circular quente atrás do prato, bokeh de cozinha clara ao fundo. Poucas folhas e grãos espalhados ao redor.
Sensação: nutrição que "enche" o bumbum, abundância saudável.
```

### 2) Lista Bumbum Cheio — `capa-lista-sq`
```
[BLOCO BASE] +
Elemento principal: uma sacola de papel kraft de mercado, aberta, transbordando alimentos 3D: abacate, banana, ovos, batata-doce, folhas verdes, tomate, aveia, iogurte, grão-de-bico. Na frente da sacola, uma prancheta/lista de compras 3D com linhas e vários "checks" verdes (sem nenhum texto legível, apenas riscos e ícones de check).
Fundo: degradê verde-folha escuro (base) para verde mais vivo (topo), brilho quente atrás da sacola, leve bokeh de feira.
Sensação: mercado sem esforço, tudo pronto, lista pronta.
```

### 3) Barriga de Biquíni — `capa-barriga-sq`
```
[BLOCO BASE] +
Elemento principal: uma personagem 3D feminina (mesmo universo do ritual: mulher brasileira, pele morena clara, cabelo castanho preso em rabo de cavalo, sorriso tranquilo) deitada de costas em um tapete de yoga creme, joelhos dobrados e pés no chão, mãos suavemente sobre o abdômen em um movimento de respiração e controle de core. Roupa esportiva azul-marinho de top e legging, SEM barriga exposta. Uma pequena chama estilizada dourada brilha suavemente ao lado do tapete como símbolo de "ativação".
Fundo: degradê terracota #C4664A, quarto claro com luz de janela ao fundo, bokeh suave.
Sensação: leveza, conforto, rotina curta e gostosa.
```

### 4) Chás Asiáticos · Shot Ativa Bumbum — `capa-cha-sq` (também Cakto)
```
[BLOCO BASE] +
Elemento principal: um bule de cerâmica creme com detalhes azul-marinho e uma xícara pequena sem alça de chá verde fumegante em primeiro plano. Ao redor, em arranjo harmônico, os 7 ingredientes em 3D: flor de hibisco vermelha, cavalinha (hastes verdes), folhas de chá verde, flor de dente-de-leão amarela, rodela de limão com raiz de gengibre, sementes de erva-doce, ramo de carqueja. Vapor suave em espiral subindo da xícara.
Fundo: degradê verde-azulado profundo (teal) #1F5F66 para azul-marinho, luz quente lateral, bokeh sutil.
Sensação: ritual de chás, calma, bem-estar, bonito de postar.
```

### 5) Combo Efeito Biquíni Completo — novo `capa-combo-sq` (também Cakto)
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
