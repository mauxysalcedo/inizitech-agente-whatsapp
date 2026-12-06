-- 007 (05/12/2026): el agente responde promociones y descuentos en vez de escalarlos.
-- 1) Texto editable 'promociones' (Mauxy lo cambia cuando publica una promo en Instagram).
insert into public.bot_textos (clave, valor, descripcion) values
($t$promociones$t$, $t$$t$,
 $t$Promociones vigentes que el agente puede ofrecer (las de Instagram). Escribe producto, precio y hasta cuándo. Ej: "Black Friday: AirPods Pro 2 a $75.000 hasta el 8 de diciembre". Si lo dejas vacío, el agente ofrece los precios rebajados y combos del catálogo.$t$)
on conflict (clave) do nothing;

-- 2) Prompt: sección de promociones + escalar solo descuentos EXTRA + recordar la etiqueta.
update public.bot_textos set
  valor = replace(replace(valor,
    $t$NUNCA: confirmes un pago$t$,
    $t$PROMOCIONES Y DESCUENTOS: si el cliente pregunta por promociones, ofertas, descuentos, rebajas o combos, o dice que vio una promo en Instagram o en redes, RESPÓNDELE TÚ (no escales): dile los productos con precio rebajado (los que dicen "antes" en el catálogo), los combos y estas promociones vigentes, con precios exactos, y manda el link de pedidos:
[PROMOCIONES]
Si pregunta por un producto en promo, dale el precio de promo y el precio de antes. Solo escala si menciona una promoción o un precio que NO aparece aquí ni en el catálogo, o si pide un descuento adicional sobre estos precios.

NUNCA: confirmes un pago$t$),
    $t$está molesto, pide descuento, pide hablar con una persona$t$,
    $t$está molesto, pide un descuento adicional a los precios y promociones de arriba, pide hablar con una persona$t$)
  || E'\nCada vez que escales, la última línea de tu respuesta DEBE ser [ESCALAR: motivo corto]. Nunca digas "ya te atendemos" sin esa línea.',
  actualizado_en = now()
where clave = 'prompt_sistema' and valor not like '%PROMOCIONES Y DESCUENTOS%';

-- 3) (05/12) Combos y promos ya tienen descuento: no hay descuento extra sobre ellos (decisión de Mauxy).
update public.bot_textos set
  valor = replace(replace(valor,
    $t$Solo escala si menciona una promoción o un precio que NO aparece aquí ni en el catálogo, o si pide un descuento adicional sobre estos precios.$t$,
    $t$Los combos y los productos en promoción YA tienen el descuento aplicado: si el cliente pide descuento sobre un combo o un producto en promo, explícale amablemente que ese precio ya es de promoción y no tiene descuento adicional, y manda el link. En ese caso NO escales. Solo escala si menciona una promoción o un precio que NO aparece aquí ni en el catálogo, o si pide descuento en un producto que no está en promoción ni es combo.$t$),
    $t$pide un descuento adicional a los precios y promociones de arriba$t$,
    $t$pide descuento en un producto que no está en promoción ni es combo$t$),
  actualizado_en = now()
where clave = 'prompt_sistema';

-- 4) (06/12) "Hola, quiero más información" = viene de un anuncio de Instagram (decisión de Mauxy).
update public.bot_textos set
  valor = replace(valor,
    $t$PROMOCIONES Y DESCUENTOS:$t$,
    $t$CLIENTES DE ANUNCIOS DE INSTAGRAM: si el primer mensaje es "Hola, quiero más información", "Hola, quiero más info", "más información" o parecido (sin decir de qué producto), viene de un anuncio de Instagram. Salúdalo en plural, dile en 1 o 2 frases las promociones y combos actuales con sus precios exactos (los productos rebajados, los combos y las promociones vigentes de abajo), pregúntale cuál le interesa y manda el link de pedidos. No escales este caso.

PROMOCIONES Y DESCUENTOS:$t$),
  actualizado_en = now()
where clave = 'prompt_sistema' and valor not like '%CLIENTES DE ANUNCIOS DE INSTAGRAM%';

-- 5) (06/12) Saber QUÉ anuncio vio el cliente (el código agrega "[Viene del anuncio de Instagram: ...]").
update public.bot_textos set
  valor = replace(valor,
    $t$pregúntale cuál le interesa y manda el link de pedidos. No escales este caso.$t$,
    $t$pregúntale cuál le interesa y manda el link de pedidos. No escales este caso.
Si el mensaje del cliente trae una línea "[Viene del anuncio de Instagram: ...]", ese es el anuncio que vio: respóndele directo sobre ese producto o promoción, con el precio del catálogo o de las promociones vigentes, y manda el link. No le menciones esa línea ni digas "vi que vienes del anuncio". Si el anuncio menciona un precio o un beneficio que no está en el catálogo ni en las promociones, no lo confirmes: escala.$t$),
  actualizado_en = now()
where clave = 'prompt_sistema' and valor not like '%[Viene del anuncio de Instagram: ...]%';
