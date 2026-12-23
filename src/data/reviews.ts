import type { Review } from '../types';

interface SeedReviewEntry {
  id: string;
  num: number;
  authorName: string;
  aromaName: string;
  rating: number;
  comment: string;
  verifiedPurchase: boolean;
  timelineWeight: number;
}

const SEED_REVIEW_ENTRIES: SeedReviewEntry[] = [
  {
    "id": "seed_rev_001",
    "num": 1,
    "authorName": "Rafael Ocampo",
    "aromaName": "Sauvage (Dior)",
    "rating": 5,
    "comment": "LLEGÓ EN 24H. BIEN EMBALADO. NO HUELE A ALCOHOL BARATO. SALIDA PICANTE Y FRESCA, SECADO CLAVADO AL QUE BUSCABA. AGUANTA TODA LA JORNADA. CALIDAD SORPRENDENTE. RECOMPRO. STOP.",
    "verifiedPurchase": true,
    "timelineWeight": 0.91052
  },
  {
    "id": "seed_rev_002",
    "num": 2,
    "authorName": "Héctor Salgado",
    "aromaName": "Bleu de Chanel (Chanel)",
    "rating": 5,
    "comment": "Brisa de cedro,\ncalidad que sorprende,\ngran fijación.",
    "verifiedPurchase": true,
    "timelineWeight": 0.67342
  },
  {
    "id": "seed_rev_003",
    "num": 3,
    "authorName": "Ing. Rodrigo Valenzuela",
    "aromaName": "Acqua di Giò (Giorgio Armani)",
    "rating": 5,
    "comment": "Perfil: inspiración cítrica marina limpia con base amaderada seca. Apertura libre de pungencia alcohólica sintética. Rendimiento en prueba (4 atomizaciones, 26 °C): ~5–6 h en piel, proyección moderada las primeras 2 h. Fidelidad olfativa percibida: muy alta. Excelente desempeño por su costo.",
    "verifiedPurchase": true,
    "timelineWeight": 0.43631
  },
  {
    "id": "seed_rev_004",
    "num": 4,
    "authorName": "Doña Esperanza Mireles",
    "aromaName": "La Vie Est Belle (Lancôme)",
    "rating": 5,
    "comment": "Ay, hija, te juro que yo pensé que por ser inspiración no iba a oler tan fino, pero qué equivocada estaba. Está bien dulcecito, sin marear ni oler corriente si te pones nomás un toquecito atrás de las orejas. Hasta mi nieta me preguntó si me habían regalado el caro porque mi suéter amaneció oliendo precioso.",
    "verifiedPurchase": true,
    "timelineWeight": 0.19921
  },
  {
    "id": "seed_rev_005",
    "num": 5,
    "authorName": "Valeria Morales",
    "aromaName": "Black Opium (YSL)",
    "rating": 5,
    "comment": "literal no creía que una inspiración pudiera quedar tan bien!! huele a café dulce con vainilla súper chic, nada artificial, y mis amigas no me creyeron cuando les dije dónde lo compré. en verano de día ni de broma porque empalaga, pero para salir los viernes es un 10/10",
    "verifiedPurchase": true,
    "timelineWeight": 0.92211
  },
  {
    "id": "seed_rev_006",
    "num": 6,
    "authorName": "Camila Serrano",
    "aromaName": "Good Girl (Carolina Herrera)",
    "rating": 5,
    "comment": "Qué horror gastar una fracción de lo que cuesta el de tienda departamental y terminar recibiendo tres cumplidos en la misma cena porque nadie notó la diferencia. Además el frasco sencillo sí cabe en mi tocador. Una tragedia absoluta, seguro tendré que pedir otro antes de fin de año.",
    "verifiedPurchase": false,
    "timelineWeight": 0.68501
  },
  {
    "id": "seed_rev_007",
    "num": 7,
    "authorName": "Sofía Benítez",
    "aromaName": "212 VIP (Carolina Herrera)",
    "rating": 5,
    "comment": "shhh… no se lo cuentes a nadie, pero esta inspiración huele más redonda y cómoda que las que he probado en otros lados. pensé que se sentiría barata al principio, y nada que ver: baja a un dulce tibio, moderno y coqueto que se queda cerquita de la piel sin marear…",
    "verifiedPurchase": true,
    "timelineWeight": 0.44791
  },
  {
    "id": "seed_rev_008",
    "num": 8,
    "authorName": "Marcos Peña",
    "aromaName": "One Million (Paco Rabanne)",
    "rating": 5,
    "comment": "Pros: captura muy bien ese dulzor especiado cálido, proyecta de maravilla las primeras horas, dura más de 7 horas en piel y el precio te deja usarlo sin miedo. Contras: el perfil sigue siendo súper reconocible en todos lados y si te pasas de tres sprays puede resultar intenso en interiores.",
    "verifiedPurchase": true,
    "timelineWeight": 0.21081
  },
  {
    "id": "seed_rev_009",
    "num": 9,
    "authorName": "Diego Alarcón",
    "aromaName": "Invictus (Paco Rabanne)",
    "rating": 5,
    "comment": "ME SORPRENDIÓ LA CALIDAD DE ESTA INSPIRACIÓN. SUPER FRESCO, ACUÁTICO Y DULZÓN, PERFECTO PARA DESPUÉS DEL GIMNASIO O DÍAS CALUROSOS. NO TIENE ESE OLOR A QUÍMICO QUE SUELE DELATAR A LAS IMITACIONES. ME DURA UNAS 6 HORAS Y EL ATOMIZADOR VA DE MARAVILLA.",
    "verifiedPurchase": true,
    "timelineWeight": 0.93371
  },
  {
    "id": "seed_rev_010",
    "num": 10,
    "authorName": "Lucas Ferreyra",
    "aromaName": "Eros (Versace)",
    "rating": 5,
    "comment": "la salida de menta con manzana verde está logradísima y sin olor raro a alcohol, luego seca en una vainilla dulzona idéntica a la vibra que buscaba. en noche fresca me aguanta sin problema 7 u 8 horas. para oficina seria es demasiado juvenil, pero para salir con amigos va sobradísimo.",
    "verifiedPurchase": true,
    "timelineWeight": 0.69661
  },
  {
    "id": "seed_rev_011",
    "num": 11,
    "authorName": "Gabriel Mendizábal",
    "aromaName": "Aventus (Creed)",
    "rating": 4,
    "comment": "tengo que ser honesto y bastante exigente porque conozco bien este perfil la calidad del aceite es claramente muy buena y no huele corriente para nada incluso varias personas me preguntaron qué traía puesto pero si me pongo minucioso siento que la piña arranca un poquito más dulce de lo que yo preferiría y me habría gustado que el toque ahumado de abedul saliera más seco desde el primer minuto además el spray tira un chorro ligeramente más cerrado de lo ideal y después de la sexta hora ya baja bastante cerca de la piel aunque para ser una inspiración la verdad cumple muy bien y no diría que es mala ni cerca solo que si afinaran esos pequeños detalles sería de diez",
    "verifiedPurchase": true,
    "timelineWeight": 0.45951
  },
  {
    "id": "seed_rev_012",
    "num": 12,
    "authorName": "Paulina Duarte",
    "aromaName": "Baccarat Rouge 540 (Maison Francis Kurkdjian)",
    "rating": 5,
    "comment": "¡¡Es algodón de azúcar con ese toque ambarado adictivo clavado!! ¡¡No podía creer el nivel de calidad al primer spray!! ¡¡Dos atomizaciones y se enteró toda la sala, sin pagar una fortuna!! ¡¡A la semana todavía lo sentía en la bufanda!! ¡¡Qué barbaridad!!",
    "verifiedPurchase": true,
    "timelineWeight": 0.22241
  },
  {
    "id": "seed_rev_013",
    "num": 13,
    "authorName": "Clara Echeverría",
    "aromaName": "Santal 33 (Le Labo)",
    "rating": 5,
    "comment": "Sándalo seco, cardamomo y cuero,\nal pedirlo dudé que fuera certero;\nme asustaba el olor a copia sencilla,\npero esta mezcla limpia de veras brilla,\ndura en mi abrigo todo el fin de semana\ny cuando baja me deja con gana.",
    "verifiedPurchase": false,
    "timelineWeight": 0.94531
  },
  {
    "id": "seed_rev_014",
    "num": 14,
    "authorName": "Alejandro Roldán",
    "aromaName": "La Nuit de l'Homme (YSL)",
    "rating": 5,
    "comment": "¿Se siente la calidad desde que lo aplicas? Sí, cero golpe alcohólico. ¿Sirve para una cita de noche? Totalmente, ese cardamomo con lavanda está muy bien logrado. ¿Proyecta a dos metros? No, mantiene ese perfil íntimo del estilo original. ¿Dura muchísimo? Unas 5 horas en mí, justo para la cena. ¿Repetiría? Sin dudarlo.",
    "verifiedPurchase": true,
    "timelineWeight": 0.70821
  },
  {
    "id": "seed_rev_015",
    "num": 15,
    "authorName": "Beatriz Luján",
    "aromaName": "Terre d'Hermès (Hermès)",
    "rating": 5,
    "comment": "Hoy tenía una presentación complicada y decidí estrenar esta inspiración que pedí por curiosidad. No esperaba que lograra esa naranja amarga con tierra húmeda y madera tan limpia y refinada. Me sentí compuesta y segura; a las cinco de la tarde seguía ahí al mover las manos. Definitivamente voy a pedir más referencias de la tienda.",
    "verifiedPurchase": true,
    "timelineWeight": 0.47111
  },
  {
    "id": "seed_rev_016",
    "num": 16,
    "authorName": "Natalia Quiroga",
    "aromaName": "Light Blue (Dolce&Gabbana)",
    "rating": 5,
    "comment": "Eh… pues mira, lo pedí para probar qué tal la tienda, pensando bueno, es un cítrico fresquito de verano, a ver qué pasa. Y oye, me sorprendió muchísimo la calidad, huele a limón recién partido súper limpito, nada de limpiador barato. Dura unas cuatro o cinco horitas, como este tipo de aromas, así que lo traigo feliz en el bolso.",
    "verifiedPurchase": true,
    "timelineWeight": 0.23401
  },
  {
    "id": "seed_rev_017",
    "num": 17,
    "authorName": "Raquel Castañeda",
    "aromaName": "Flowerbomb (Viktor&Rolf)",
    "rating": 5,
    "comment": "Inspiración muy fiel: pachulí y flores bien dulces, cero olor sintético. Aguanta toda la tarde en el suéter. No echar más de dos sprays en coche cerrado. Pedir otro frasco antes de que se acabe. Comprar café y papel de cocina.",
    "verifiedPurchase": true,
    "timelineWeight": 0.95691
  },
  {
    "id": "seed_rev_018",
    "num": 18,
    "authorName": "Daniela Paredes",
    "aromaName": "Daisy (Marc Jacobs)",
    "rating": 5,
    "comment": "Probé esta inspiración para el diario y qué grata sorpresa: huele a recién bañada con ese floral suave, luminoso y súper fino que no invade en la oficina. Calidad mucho más alta de lo que esperaba por el precio. Ligera (~4–5 h), tal cual el estilo. 10/10 para diario.",
    "verifiedPurchase": true,
    "timelineWeight": 0.71981
  },
  {
    "id": "seed_rev_019",
    "num": 19,
    "authorName": "Rocío Santamaría",
    "aromaName": "Libre (YSL)",
    "rating": 5,
    "comment": "INSPIRACIÓN DE ALTO NIVEL CONQUISTA LA OFICINA: LAVANDA Y AZAHAR CON CALIDAD SORPRENDENTE, GRAN FIJACIÓN Y SIN RASTRO DE ALCOHOL BARATO.",
    "verifiedPurchase": true,
    "timelineWeight": 0.48271
  },
  {
    "id": "seed_rev_020",
    "num": 20,
    "authorName": "Irene Solís",
    "aromaName": "My Way (Giorgio Armani)",
    "rating": 5,
    "comment": "Me lo puse una mañana de domingo con camisa blanca recién planchada, todavía con la duda típica de estrenar una inspiración. Al salir del elevador ya brillaban los nardos dulces con nitidez; tres horas después, tomando café en la terraza, había asentado cremoso, limpio y tan fino que me ganó por completo.",
    "verifiedPurchase": false,
    "timelineWeight": 0.24561
  },
  {
    "id": "seed_rev_021",
    "num": 21,
    "authorName": "Amparo Velasco",
    "aromaName": "Angel (Mugler)",
    "rating": 5,
    "comment": "Estimado equipo de atención al cliente: escribo para felicitarles por la calidad del producto recibido. La inspiración refleja con notable fidelidad ese carácter intenso, dulce y con pachulí profundo que buscaba, sin resultar tosca ni artificial en la salida. Quedo muy satisfecha, y advierto a nuevos clientes que basta una pulverización para toda la tarde. Atentamente.",
    "verifiedPurchase": true,
    "timelineWeight": 0.00851
  },
  {
    "id": "seed_rev_022",
    "num": 22,
    "authorName": "Verónica Méndez",
    "aromaName": "Alien (Mugler)",
    "rating": 5,
    "comment": "A diferencia de otras equivalencias que convierten este aroma en un floral pesado o plano, esta versión logra un jazmín solar, limpio y brillante muy bien equilibrado. En la piel evoluciona de maravilla y deja estela real al caminar, plantándole cara perfectamente al perfil de referencia.",
    "verifiedPurchase": true,
    "timelineWeight": 0.73141
  },
  {
    "id": "seed_rev_023",
    "num": 23,
    "authorName": "Julieta Carvajal",
    "aromaName": "Olympéa (Paco Rabanne)",
    "rating": 5,
    "comment": "Paso 1: aplicar dos pulverizaciones detrás de cada oreja. Paso 2: notar que desde el inicio no molesta el alcohol y esperar diez minutos a que asiente. Paso 3: disfrutar el contraste limpio de vainilla con punto salado tan bien conseguido. Precaución: no exceder en días de más de 30 °C.",
    "verifiedPurchase": true,
    "timelineWeight": 0.49431
  },
  {
    "id": "seed_rev_024",
    "num": 24,
    "authorName": "Lic. Fernando Galindo",
    "aromaName": "Scandal (Jean Paul Gaultier)",
    "rating": 4,
    "comment": "Se hace constar que la fragancia acredita una calidad superior a la media del mercado de inspiraciones, destacando una nota de miel persistente y fijación superior a siete horas. No obstante, bajo un estándar riguroso, se deja observación de tres detalles menores: la salida requiere unos doce minutos adicionales para redondearse, el dulzor resulta ligeramente más lineal de lo deseado en el secado final y la etiqueta frontal vino desplazada cerca de un milímetro. Salvando dichas precisiones de exigencia personal, no se le reprocha defecto grave y se recomienda su adquisición.",
    "verifiedPurchase": true,
    "timelineWeight": 0.25721
  },
  {
    "id": "seed_rev_025",
    "num": 25,
    "authorName": "Dra. Marina Orozco",
    "aromaName": "Lady Million (Paco Rabanne)",
    "rating": 5,
    "comment": "Evaluación en piel seca a 22 °C. Sorprende la ausencia de notas ásperas iniciales: apertura frutal limpia (frambuesa perceptible), transición fluida a flores blancas (azahar/jazmín) y secado prolongado de miel y ámbar. Persistencia medida: 6–7 horas con proyección media-alta en las dos primeras. Calidad de formulación altamente satisfactoria.",
    "verifiedPurchase": true,
    "timelineWeight": 0.02011
  },
  {
    "id": "seed_rev_026",
    "num": 26,
    "authorName": "Tamara Cisneros",
    "aromaName": "Le Male (Jean Paul Gaultier)",
    "rating": 5,
    "comment": "¡No puedo creer que esta inspiración haya capturado semejante peligro en un frasco! Esa lavanda de barbería con menta fresca y vainilla cálida está tan bien trabajada que no le pide nada al recuerdo que yo tenía. ¡Me deja sin argumentos!",
    "verifiedPurchase": true,
    "timelineWeight": 0.74301
  },
  {
    "id": "seed_rev_027",
    "num": 27,
    "authorName": "Óscar Barragán",
    "aromaName": "Ultra Male (Jean Paul Gaultier)",
    "rating": 5,
    "comment": "Ingredientes: pera madura en almíbar lograda con precisión, vainilla oscura bien integrada, pizca de canela y toque de menta sin sabor artificial. Mezclar con paciencia hasta obtener una inspiración golosa y de gran aguante. Servir de noche y con clima fresco para disfrutar su máxima calidad.",
    "verifiedPurchase": false,
    "timelineWeight": 0.50591
  },
  {
    "id": "seed_rev_028",
    "num": 28,
    "authorName": "Don Ernesto Villalobos",
    "aromaName": "Boss Bottled (Hugo Boss)",
    "rating": 5,
    "comment": "No hace falta vaciar la cartera para oler como se debe: esta inspiración de manzana con canela va limpia, educada y sin el tufo corriente de otros lados. Aguanta bien en la oficina y, como decía mi abuelo, lo bueno, si bien hecho y a buen precio, dos veces bueno.",
    "verifiedPurchase": true,
    "timelineWeight": 0.26881
  },
  {
    "id": "seed_rev_029",
    "num": 29,
    "authorName": "Arturo Lozano",
    "aromaName": "The One (Dolce&Gabbana)",
    "rating": 5,
    "comment": "Noche despejada y templada: condiciones óptimas para disfrutar una inspiración sorprendentemente pulida de tabaco suave, ámbar y especias dulces. Calidad olfativa despejada desde el minuto uno, con proyección íntima y elegante en torno a las cinco horas; ideal llevarla para citas cercanas.",
    "verifiedPurchase": true,
    "timelineWeight": 0.03171
  },
  {
    "id": "seed_rev_030",
    "num": 30,
    "authorName": "Santiago Mejía",
    "aromaName": "Gentleman (Givenchy)",
    "rating": 5,
    "comment": "—¿Ya probaste la inspiración que pediste?\n—Sí, antes de salir hoy.\n—¿Y qué tal? ¿Se nota copia barata?\n—Para nada, hermano. Ese iris empolvado con cuero suave quedó súper fino y limpio. Me duró toda la junta.\n—Pásame el enlace, la necesito para la boda.",
    "verifiedPurchase": true,
    "timelineWeight": 0.75461
  },
  {
    "id": "seed_rev_031",
    "num": 31,
    "authorName": "Emilio Contreras",
    "aromaName": "Y EDP (YSL)",
    "rating": 5,
    "comment": "¡PSSSSHT! ¡ZAS! Salida vibrante de manzana y jengibre sin ese olor químico que temía. «¿Y de verdad aguanta siendo inspiración?» —¡Claaaaro que sí, socio! Unas 7 horas firmes y frescas. ¡Aprobada con honores por el gremio de los cumplidos!",
    "verifiedPurchase": true,
    "timelineWeight": 0.51751
  },
  {
    "id": "seed_rev_032",
    "num": 32,
    "authorName": "Iván Figueroa",
    "aromaName": "MYSLF (YSL)",
    "rating": 5,
    "comment": "1. Retire la tapa y sostenga el atomizador a 15 cm de la piel limpia. 2. Aplique de 3 a 4 pulverizaciones. 3. Verifique la calidad: salida cítrica nítida y corazón de azahar muy limpio, sin distorsiones sintéticas. Resultado esperado: máxima versatilidad diaria a una fracción del costo tradicional.",
    "verifiedPurchase": true,
    "timelineWeight": 0.28041
  },
  {
    "id": "seed_rev_033",
    "num": 33,
    "authorName": "Karla Escobar",
    "aromaName": "Paradoxe (Prada)",
    "rating": 5,
    "comment": "¡Me encantó la calidad! Pera + floral blanco limpio + ámbar dulzón súper fieles. A la hora en piel se siente carísimo. Dos cumplidos hoy en la oficina y el frasco minimalista de la tienda es comodísimo para llevar en la bolsa. Repetir.",
    "verifiedPurchase": true,
    "timelineWeight": 0.04331
  },
  {
    "id": "seed_rev_034",
    "num": 34,
    "authorName": "Andrea Ibarra",
    "aromaName": "Idôle (Lancôme)",
    "rating": 5,
    "comment": "Si fuera una película, sería esa comedia romántica luminosa y bien producida que sorprende incluso siendo de presupuesto moderado. Rosa limpia, pera jugosa y fondo almizclado sin aristas artificiales. El envase sencillo es mucho más práctico para el bolso que otros diseños frágiles. Una delicia para diario.",
    "verifiedPurchase": false,
    "timelineWeight": 0.76621
  },
  {
    "id": "seed_rev_035",
    "num": 35,
    "authorName": "Brenda Maldonado",
    "aromaName": "Mon Paris (YSL)",
    "rating": 5,
    "comment": "Primer tiempo: frutos rojos jugosos (fresa y frambuesa) elaborados con notable nitidez. Plato fuerte: flores blancas dulces en equilibrio generoso. Postre: almizcle limpio que permanece en la ropa. Excelente calidad en cada etapa; maridaje ideal para cita sin prisa.",
    "verifiedPurchase": true,
    "timelineWeight": 0.52911
  },
  {
    "id": "seed_rev_036",
    "num": 36,
    "authorName": "Lucía Navarro",
    "aromaName": "Miss Dior (Dior)",
    "rating": 5,
    "comment": "Hoy llega una grata sorpresa aromática que demuestra que una inspiración bien hecha no tiene por qué oler simple. Una nube de rosa suave, ligeramente empolvada y dulce te acompañará con elegancia en reuniones de día. El atomizador reparte bruma pareja; disfruta los cumplidos.",
    "verifiedPurchase": true,
    "timelineWeight": 0.29201
  },
  {
    "id": "seed_rev_037",
    "num": 37,
    "authorName": "Lorena Fuentes",
    "aromaName": "J'adore (Dior)",
    "rating": 5,
    "comment": "Concepto: 1 frasco de inspiración floral frutal dorada. Calidad percibida: muy alta, luminosa y bien ensamblada desde el inicio hasta el secado. Entrega: rápida y protegida. Saldo emocional: totalmente satisfecha, superó mis expectativas para eventos y oficina.",
    "verifiedPurchase": true,
    "timelineWeight": 0.05491
  },
  {
    "id": "seed_rev_038",
    "num": 38,
    "authorName": "Marta Cabello",
    "aromaName": "Coco Mademoiselle (Chanel)",
    "rating": 5,
    "comment": "En sesión ordinaria se constata que la inspiración logra abrir con naranja marcada y evolucionar hacia un pachulí limpio con rosa elegante, sin rastro sintético. Por unanimidad de las asistentes se confirma su excelente duración (superior a 7–8 horas). Funciona igual de bien con blazer que con mezclilla.",
    "verifiedPurchase": true,
    "timelineWeight": 0.77781
  },
  {
    "id": "seed_rev_039",
    "num": 39,
    "authorName": "Dra. Pilar Hinojosa",
    "aromaName": "Chanel No. 5 (Chanel)",
    "rating": 5,
    "comment": "Estado general: sorprendentemente fiel a un perfil nada fácil de replicar. Se detectan aldehídos jabonosos pulidos, flores empolvadas bien integradas y fondo cálido sin desviaciones ásperas. Diagnóstico: excelente trabajo de formulación; recomendado para amantes de los clásicos que valoran la calidad.",
    "verifiedPurchase": true,
    "timelineWeight": 0.54071
  },
  {
    "id": "seed_rev_040",
    "num": 40,
    "authorName": "Nicolás Bravo",
    "aromaName": "Chance (Chanel)",
    "rating": 5,
    "comment": "Presentación: envase limpio y funcional. Jugabilidad: excelente, floral cítrico con pimienta rosa muy bien replicado y sin salida artificial. Duración de la partida: unas 5–6 horas agradables antes de quedar a ras de piel. Relación calidad-precio sobresaliente. Nota: 10/10 en su categoría.",
    "verifiedPurchase": true,
    "timelineWeight": 0.30361
  },
  {
    "id": "seed_rev_041",
    "num": 41,
    "authorName": "Tomás Rivera",
    "aromaName": "Allure Homme Sport (Chanel)",
    "rating": 5,
    "comment": "A ver, voy a ser súper sincero: pedí esta inspiración escéptico porque la naranja cremosa con maderas limpias es difícil de clavar. Pues me calló la boca. Huele pulidísimo, fresco y súper caro desde que seca, ideal para gimnasio, oficina o comida familiar. No duden en probarla.",
    "verifiedPurchase": false,
    "timelineWeight": 0.06651
  },
  {
    "id": "seed_rev_042",
    "num": 42,
    "authorName": "Silvia Montoya",
    "aromaName": "L'Eau d'Issey (Issey Miyake)",
    "rating": 5,
    "comment": "Nunca imaginé que una inspiración pudiera sentirse tan transparente, como cortina blanca moviéndose tras la lluvia. Hay agua fría, flor de loto y un limón sutilísimo que jamás suena falso ni agresivo. Se queda reposando sobre la piel con la limpieza serena de algo hecho con mucho cuidado.",
    "verifiedPurchase": true,
    "timelineWeight": 0.78941
  },
  {
    "id": "seed_rev_043",
    "num": 43,
    "authorName": "Kevin Delgado",
    "aromaName": "CK One (Calvin Klein)",
    "rating": 5,
    "comment": "Sale cítrico, limpio, cero truco ni alcohol,\nesta inspiración me sube vibra mejor que el sol.\nFresco, unisex, calidad que no falla,\ncinco horas firmes dándolo todo en batalla.",
    "verifiedPurchase": true,
    "timelineWeight": 0.55231
  },
  {
    "id": "seed_rev_044",
    "num": 44,
    "authorName": "Teresa Zamora",
    "aromaName": "Eternity (Calvin Klein)",
    "rating": 5,
    "comment": "Aroma que no defrauda,\nflor limpia en camisa blanca,\nfiel reflejo de calidad\nque con los días no cansa.",
    "verifiedPurchase": true,
    "timelineWeight": 0.31521
  },
  {
    "id": "seed_rev_045",
    "num": 45,
    "authorName": "Jimena Aguilar",
    "aromaName": "Euphoria (Calvin Klein)",
    "rating": 5,
    "comment": "—¿Se nota que es una inspiración al olerla? —Para nada, esa fruta oscura con fondo amaderado está ensamblada con mucha fineza.\n—¿Conserva el aire nocturno? —Sí, de abrigo y luz tenue.\n—¿Y la fijación? —Sobra para una cena larga; la calidad me sorprendió muchísimo.",
    "verifiedPurchase": true,
    "timelineWeight": 0.0781
  },
  {
    "id": "seed_rev_046",
    "num": 46,
    "authorName": "Álvaro Campos",
    "aromaName": "Obsession (Calvin Klein)",
    "rating": 5,
    "comment": "A: (Se acerca y olfatea) Vaya, ese ámbar con especias sí tiene porte.\nB: ¿Adivinas? Es la inspiración que pedí esta semana.\nA: No te creo, no huele nada sintético ni barato.\nB: En verano no me la pongo, pero con este frío abriga y dura increíble.",
    "verifiedPurchase": true,
    "timelineWeight": 0.801
  },
  {
    "id": "seed_rev_047",
    "num": 47,
    "authorName": "Raúl Guzmán",
    "aromaName": "Fahrenheit (Dior)",
    "rating": 5,
    "comment": "Sinceramente pensé que nadie se atrevería a hacer bien un perfil tan raro de hoja de violeta, cuero y ese aire mineral inconfundible. Al primer spray me dio una sonrisa: no suavizaron la personalidad ni metieron un dulzor falso. Calidad enorme para un clásico tan difícil.",
    "verifiedPurchase": true,
    "timelineWeight": 0.5639
  },
  {
    "id": "seed_rev_048",
    "num": 48,
    "authorName": "Hugo Domínguez",
    "aromaName": "Dior Homme (Dior)",
    "rating": 5,
    "comment": "Lo apliqué sobre el cuello del abrigo antes de bajar al metro, dudando de si mantendría la compostura. Durante toda la mañana me envolvió esa madera limpia y elegante sin una sola nota fuera de lugar; al colgar la prenda en casa por la noche, seguía ahí, fino y fiel.",
    "verifiedPurchase": false,
    "timelineWeight": 0.3268
  },
  {
    "id": "seed_rev_049",
    "num": 49,
    "authorName": "Víctor Castellanos",
    "aromaName": "Dior Homme Intense (Dior)",
    "rating": 5,
    "comment": "El iris temía perder su elegancia si alguien intentaba recrearlo fuera de las grandes casas. Pero al encontrarse con esta vainilla cálida, ese cacao seco y unas maderas tan bien pulidas, entendió que el buen gusto no entiende de etiquetas. Cuando llegó el invierno, volvió a brillar como rey.",
    "verifiedPurchase": true,
    "timelineWeight": 0.0897
  },
  {
    "id": "seed_rev_050",
    "num": 50,
    "authorName": "Adrián Pacheco",
    "aromaName": "Neroli Portofino (Tom Ford)",
    "rating": 5,
    "comment": "Yo: «Quiero oler a jabón fino y vacaciones en la costa italiana sin gastar una quincena».\nMi cartera: «Por fin tomas una decisión inteligente».\nYo al olerlo: «¿Y encima se siente tan limpio y dura unas cuatro o cinco horas? ¡Benditas inspiraciones bien hechas!».",
    "verifiedPurchase": true,
    "timelineWeight": 0.8126
  },
  {
    "id": "seed_rev_051",
    "num": 51,
    "authorName": "Bruno Salazar",
    "aromaName": "Tobacco Vanille (Tom Ford)",
    "rating": 5,
    "comment": "Oye ya probé el frasco. No me creía que una inspiración lograra ese tabaco dulce, especias y vainilla tan densos y finos. Cero olor artificial. Dos sprays y aguantó hasta la mañana sig. 10/10 para frío.",
    "verifiedPurchase": true,
    "timelineWeight": 0.5755
  },
  {
    "id": "seed_rev_052",
    "num": 52,
    "authorName": "Fernanda Correa",
    "aromaName": "Lost Cherry (Tom Ford)",
    "rating": 4,
    "comment": "Asunto: Comentario honesto y detallado sobre la inspiración de Lost Cherry\nHola: escribo tras dos semanas de uso constante. Quiero aclarar antes que nada que la calidad del aroma es excelente: la cereza con licor y almendra huele realista, redonda y totalmente libre de olor a alcohol barato. Ahora bien, siendo una clienta bastante exigente, siento que la proyección baja a ras de piel alrededor de la cuarta hora y media y me habría gustado que el matiz amargo de la almendra se mantuviera más marcado en el secado. Además, la paquetería entregó una hora después de la ventana estimada y echo de menos que aún no ofrezcan formato de 15 ml para bolso. Sigue siendo una gran inspiración, simplemente dejo mis observaciones para cuando sigan puliendo la línea. Saludos.",
    "verifiedPurchase": true,
    "timelineWeight": 0.3384
  },
  {
    "id": "seed_rev_053",
    "num": 53,
    "authorName": "Jorge Bustamante",
    "aromaName": "Oud Wood (Tom Ford)",
    "rating": 5,
    "comment": "Amigo, al fin estrené la inspiración en la cena del jueves. Tenía miedo de que el oud oliera raro o tosco, pero qué va: pura madera limpia, pulida y elegante. Para ser versión inspirada, la calidad se nota a kilómetros; muy cómoda para ocasiones formales.",
    "verifiedPurchase": true,
    "timelineWeight": 0.1013
  },
  {
    "id": "seed_rev_054",
    "num": 54,
    "authorName": "Rubén Gallegos",
    "aromaName": "Bitter Peach (Tom Ford)",
    "rating": 5,
    "comment": "ruben_g: Probé hoy esta inspiración. Arranca como durazno maduro con un toque licoroso súper realista.\nLector: ¿No huele a esencia de dulce barato o perfume de farmacia?\nruben_g: Para nada, ahí está lo bueno: enseguida aparece el matiz amargo y amaderado que le da cuerpo y elegancia. Muy bien conseguida.",
    "verifiedPurchase": true,
    "timelineWeight": 0.8242
  },
  {
    "id": "seed_rev_055",
    "num": 55,
    "authorName": "Mónica Estrada",
    "aromaName": "Rose Prick (Tom Ford)",
    "rating": 5,
    "comment": "Tenía curiosidad por saber cómo resolvería una tienda de inspiraciones una rosa tan particular. La respuesta fue sobresaliente: pimienta vibrante y un trasfondo terroso con pachulí que le quitan cualquier aire genérico o empalagoso. Un floral con carácter, bien estructurado y muy por encima de lo esperado.",
    "verifiedPurchase": false,
    "timelineWeight": 0.5871
  },
  {
    "id": "seed_rev_056",
    "num": 56,
    "authorName": "Pablo Córdoba",
    "aromaName": "Naxos (Xerjoff)",
    "rating": 5,
    "comment": "Noche fría, suéter de lana y esta inspiración de miel, lavanda y tabaco suave que te hace dudar de cómo lograron tanta calidad a este precio. Una estela cálida y elegante que todavía se siente al amanecer.",
    "verifiedPurchase": true,
    "timelineWeight": 0.35
  },
  {
    "id": "seed_rev_057",
    "num": 57,
    "authorName": "Guillermo Rivas",
    "aromaName": "Erba Pura (Xerjoff)",
    "rating": 5,
    "comment": "Erba Pura (inspiración): explosión frutal dulce y tropical sobre base almizclada limpia, elaborada con excelente rendimiento. Se utiliza para demostrar que una versión inspirada puede permanecer en la ropa durante días sin perder nitidez ni oler corriente.",
    "verifiedPurchase": true,
    "timelineWeight": 0.1129
  },
  {
    "id": "seed_rev_058",
    "num": 58,
    "authorName": "Laura Becerra",
    "aromaName": "Kirke (Tiziana Terenzi)",
    "rating": 5,
    "comment": "Inspiración frutal concebida para climas cálidos, caracterizada por maracuyá y melocotón nítidos sobre un almizcle de notable fijación. Quienes la han probado destacan que conserva la potencia proyectiva del estilo original y un secado suave libre de asperezas químicas.",
    "verifiedPurchase": true,
    "timelineWeight": 0.8358
  },
  {
    "id": "seed_rev_059",
    "num": 59,
    "authorName": "Dra. Regina Padilla",
    "aromaName": "Delina (Parfums de Marly)",
    "rating": 5,
    "comment": "Indicación: 1 a 2 pulverizaciones máximo. Perfil evaluado: rosa luminosa con toque ácido realista de lichi y ruibarbo. Resultados clínicos: excelente calidad desde la salida, cumplidos frecuentes y duración aproximada de 8 horas. Advertencia: puede causar que nadie crea que es una inspiración.",
    "verifiedPurchase": true,
    "timelineWeight": 0.5987
  },
  {
    "id": "seed_rev_060",
    "num": 60,
    "authorName": "Carolina Vega",
    "aromaName": "Oriana (Parfums de Marly)",
    "rating": 5,
    "comment": "Artículo: 1 frasco minimalista de la tienda. Notas percibidas: frutos rojos, flor de azahar y malvavisco cremoso muy bien logrados, sin sensación artificial. Nivel actual: tres cuartos tras un mes de uso intenso. Estado: encantada con la calidad y esperando reponer.",
    "verifiedPurchase": true,
    "timelineWeight": 0.3616
  },
  {
    "id": "seed_rev_061",
    "num": 61,
    "authorName": "Patricia Nájera",
    "aromaName": "Angels' Share (Kilian)",
    "rating": 5,
    "comment": "[x] Huele increíblemente fiel a coñac cálido, manzana y canela\n[x] Calidad suave y redonda sin alcohol molesto\n[x] Proyecta de maravilla las primeras 3 horas\n[x] Permanece fijo en la bufanda al día siguiente\n[ ] Usable con 30 °C de calor (ni lo intenten)",
    "verifiedPurchase": true,
    "timelineWeight": 0.1245
  },
  {
    "id": "seed_rev_062",
    "num": 62,
    "authorName": "Omar Téllez",
    "aromaName": "Khamrah (Lattafa)",
    "rating": 5,
    "comment": "15 de diciembre: primera prueba de esta inspiración con frío nocturno; canela, dátil y vainilla especiada que se sienten súper finos. 24 de diciembre: aguantó desde la cena hasta el recalentado del día siguiente. Recordatorio: pedir un segundo frasco antes de que se agote en invierno.",
    "verifiedPurchase": false,
    "timelineWeight": 0.8474
  },
  {
    "id": "seed_rev_063",
    "num": 63,
    "authorName": "César Robles",
    "aromaName": "Asad (Lattafa)",
    "rating": 5,
    "comment": "Punto de partida: pimienta negra y especias muy limpias, sin el inicio áspero que temía. Cruce principal: tabaco seco con vainilla cálida bien ensamblada. Destino final: un fondo ambarado dulce de excelente calidad y fijación nocturna.",
    "verifiedPurchase": true,
    "timelineWeight": 0.6103
  },
  {
    "id": "seed_rev_064",
    "num": 64,
    "authorName": "Mariana Pizarro",
    "aromaName": "Yara (Lattafa)",
    "rating": 5,
    "comment": "Ubicación exacta: un batido suave y limpio de frutas dulces con vainilla cremosa. Calidad percibida: muy superior a lo que cuesta, cero sensación artificial. Nota de viaje: si la dejas reposar un par de semanas mejora aún más su fijación para diario.",
    "verifiedPurchase": true,
    "timelineWeight": 0.3732
  },
  {
    "id": "seed_rev_065",
    "num": 65,
    "authorName": "Tania Herrera",
    "aromaName": "Fakhar (Lattafa)",
    "rating": 5,
    "comment": "SI buscas un floral blanco dulce de nardo y jazmín con calidad real\nY valoras una salida limpia sin golpe químico\nENTONCES prueba esta inspiración.\nResultado: fijación sobresaliente y relación calidad-precio difícil de igualar.",
    "verifiedPurchase": true,
    "timelineWeight": 0.1361
  },
  {
    "id": "seed_rev_072",
    "num": 72,
    "authorName": "Andrés Felipe Mora",
    "aromaName": "Hacivat (Nishane)",
    "rating": 5,
    "comment": "Título: «Calidad y fijación inesperadas en salida de piña y musgo de roble».\nEtiquetas: gran-rendimiento, fiel-al-perfil.\nDescripción: Se adquirió para probar la inspiración y terminó proyectando limpia toda la jornada laboral.\nEstado: Cerrado con cinco estrellas y recomendación total.",
    "verifiedPurchase": true,
    "timelineWeight": 0.39385
  },
  {
    "id": "seed_rev_073",
    "num": 73,
    "authorName": "Carlos Santoyo",
    "aromaName": "Interlude Man (Amouage)",
    "rating": 5,
    "comment": "Asunto: ¿Es normal que una inspiración huela con tanta profundidad a humo, incienso y orégano?\nPrioridad: Baja (mera sorpresa).\nRespuesta del equipo: Sí, se emplean resinas de alta calidad para respetar el perfil. Usar con moderación (una pulverización basta) y disfrutar su evolución cálida tras la primera media hora.",
    "verifiedPurchase": true,
    "timelineWeight": 0.15674
  },
  {
    "id": "seed_rev_074",
    "num": 74,
    "authorName": "Javier Montes",
    "aromaName": "Reflection Man (Amouage)",
    "rating": 5,
    "comment": "Aviso importante: el uso habitual de esta inspiración floral blanca limpia —con neroli, jazmín y madera cremosa sorprendentemente bien equilibrados— puede provocar que te acostumbres a oler impecable todos los días y te cueste volver a gastar de más en perfumería tradicional.",
    "verifiedPurchase": true,
    "timelineWeight": 0.87964
  },
  {
    "id": "seed_rev_075",
    "num": 75,
    "authorName": "Alicia Rueda",
    "aromaName": "Rive Gauche (YSL)",
    "rating": 5,
    "comment": "Composición aromática: aldehídos jabonosos, rosa fría y matiz metálico ejecutados con notable limpieza. Instrucciones: llevar con camisa blanca bien planchada. No subestimar por ser inspiración; conserva intacta la elegancia seca de tocador clásico.",
    "verifiedPurchase": true,
    "timelineWeight": 0.64254
  },
  {
    "id": "seed_rev_076",
    "num": 76,
    "authorName": "Gloria Tapia",
    "aromaName": "Opium (YSL)",
    "rating": 5,
    "comment": "Querida Elena: te escribo después de estrenar esta inspiración en una cena fría de otoño. Me sorprendió la calidad: puro clavo, incienso, ámbar y misterio —sin suavizarlo ni volverlo artificial—. Si algún día lo pides, úsalo de noche y sin prisa. Un abrazo.",
    "verifiedPurchase": false,
    "timelineWeight": 0.40544
  },
  {
    "id": "seed_rev_077",
    "num": 77,
    "authorName": "Rebeca Sandoval",
    "aromaName": "Hypnotic Poison (Dior)",
    "rating": 5,
    "comment": "INSPIRACIÓN DE HYPNOTIC POISON SORPRENDE EN DÍAS DE LLUVIA: ALMENDRA DULCE, VAINILLA CREMOSA Y UN TOQUE SUTIL DE COCO QUE SE MANTIENEN FIELES E INTACTOS EN PIEL DURANTE HORAS. CON DOS PULVERIZACIONES BASTA.",
    "verifiedPurchase": true,
    "timelineWeight": 0.16834
  },
  {
    "id": "seed_rev_078",
    "num": 78,
    "authorName": "Cristina Medina",
    "aromaName": "Poison (Dior)",
    "rating": 5,
    "comment": "Por este medio se informa que esta inspiración no guarda relación con copias ligeras o diluidas. Reproduce con gran fuerza las notas intensas de ciruela oscura, especias e incienso con una estela altamente reconocible y excelente calidad. Úsese con criterio en oficinas cerradas.",
    "verifiedPurchase": true,
    "timelineWeight": 0.89124
  },
  {
    "id": "seed_rev_079",
    "num": 79,
    "authorName": "Lic. Roberto Juárez",
    "aromaName": "Cool Water (Davidoff)",
    "rating": 5,
    "comment": "Cláusula primera (Calidad): el frasco entrega frescura marina, menta y lavanda clásica con sensación limpia, sin olor químico. Cláusula segunda (Duración): vigencia satisfactoria de 4 a 5 horas según clima. Cláusula tercera (Costo-beneficio): ambas partes confirman plena satisfacción para diario y gimnasio.",
    "verifiedPurchase": true,
    "timelineWeight": 0.65414
  },
  {
    "id": "seed_rev_080",
    "num": 80,
    "authorName": "Lic. Enrique Olvera",
    "aromaName": "Grey Flannel (Geoffrey Beene)",
    "rating": 5,
    "comment": "Visto el desempeño aromático, se determina que esta inspiración respeta con seriedad la apertura verde de violeta clásica y su posterior asentamiento jabonoso y limpio. Habiéndose comprobado su buena calidad de mezcla, se absuelve de toda duda previa y se recomienda para otoño.",
    "verifiedPurchase": true,
    "timelineWeight": 0.41704
  },
  {
    "id": "seed_rev_081",
    "num": 81,
    "authorName": "Joaquín Peralta",
    "aromaName": "Drakkar Noir (Guy Laroche)",
    "rating": 5,
    "comment": "Tiempo: firme y nítido. Compás inicial: lavanda fresca y hierbas de barbería ochentera sin estridencias artificiales. Desarrollo: musgo de roble, pino y cuero suave bien afinados. Coda: madera limpia a ras de piel. Excelente interpretación en noches frescas.",
    "verifiedPurchase": true,
    "timelineWeight": 0.17994
  },
  {
    "id": "seed_rev_082",
    "num": 82,
    "authorName": "Felipe Granados",
    "aromaName": "Azzaro Chrome (Azzaro)",
    "rating": 5,
    "comment": "Si hace un calor traicionero,\nesta es mi apuesta del día,\ncítrico de agua muy fría,\nfino, limpio y muy sincero.\nEn la piel brilla certero,\nde nueve hasta mediodía;\nhuele a calma y alegría,\ncuidando bien mi dinero.\nLa calidad es real,\nhuele a recién levantado,\nsin un toque artificial.\nAunque no dure pesado,\nen la oficina es vital\ny me dejó encantado.",
    "verifiedPurchase": true,
    "timelineWeight": 0.90284
  },
  {
    "id": "seed_rev_083",
    "num": 83,
    "authorName": "Paco Trujillo",
    "aromaName": "A*Men (Mugler)",
    "rating": 5,
    "comment": "En pleno invierno es un vicio,\ncafé dulce y bien tostao;\nde tan buena calidad,\ncon dos sprays voy perfumao.",
    "verifiedPurchase": false,
    "timelineWeight": 0.66574
  },
  {
    "id": "seed_rev_084",
    "num": 84,
    "authorName": "Gerardo Núñez",
    "aromaName": "Le Male Elixir (Jean Paul Gaultier)",
    "rating": 5,
    "comment": "Pedí una versión inspirada\nen miel y vainilla tostada.\nTiene tal fijación,\ncalidad y atención,\nque en julio me deja encantada… no, ¡asfixiada!",
    "verifiedPurchase": true,
    "timelineWeight": 0.42864
  },
  {
    "id": "seed_rev_085",
    "num": 85,
    "authorName": "Estefanía León",
    "aromaName": "Stronger With You (Emporio Armani)",
    "rating": 5,
    "comment": "Sale dulce con cardamomo y castaña muy fieles,\nTodavía a las ocho horas se siente en la bufanda,\nResulta sorprendente lo limpia que es la mezcla,\nOjo con pasarse porque proyecta de verdad,\nNadie imagina que es una inspiración al olerla,\nGusto cálido y ambarado de gran nivel,\nExcelente para el frío aunque en verano pesa,\nRepetiría sin dudarlo al llegar a la mitad.",
    "verifiedPurchase": true,
    "timelineWeight": 0.19154
  },
  {
    "id": "seed_rev_086",
    "num": 86,
    "authorName": "Alfonso Zepeda",
    "aromaName": "Armani Code (Giorgio Armani)",
    "rating": 5,
    "comment": "Fiel; elegante; tonka suave; toque atalcado; buena calidad; sin olor barato; noche de traje; 5–6 h; repetir.",
    "verifiedPurchase": true,
    "timelineWeight": 0.91444
  },
  {
    "id": "seed_rev_087",
    "num": 87,
    "authorName": "Martín Escamilla",
    "aromaName": "Acqua di Giò Profumo (Giorgio Armani)",
    "rating": 4,
    "comment": "Conclusión principal: mantiene con notable fidelidad el ADN marino e inciensado y la calidad del aceite es indiscutiblemente buena para una inspiración. Puntos de mejora bajo criterio estricto: en mi piel exige 5 atomizaciones en lugar de 3 para lograr la presencia ideal, el toque de incienso podría arrancar un poco más oscuro y se agradecería una tapa magnética más pesada. Veredicto: producto sólido y muy recomendable para oficina, a medio paso de la perfección.",
    "verifiedPurchase": true,
    "timelineWeight": 0.67734
  },
  {
    "id": "seed_rev_088",
    "num": 88,
    "authorName": "Alejandra Ponce",
    "aromaName": "Sì (Giorgio Armani)",
    "rating": 5,
    "comment": "Se evaluó esta inspiración de Sì en uso cotidiano durante cuatro semanas. La composición exhibe apertura nítida de grosella negra ligeramente licorosa, corazón floral limpio y base dulce amaderada de calidad destacada. Se concluye fidelidad elevada, buena fijación y excelente versatilidad diaria.",
    "verifiedPurchase": true,
    "timelineWeight": 0.44024
  },
  {
    "id": "seed_rev_089",
    "num": 89,
    "authorName": "Sebastián Uribe",
    "aromaName": "Born in Roma (Valentino)",
    "rating": 5,
    "comment": "Hipótesis: una inspiración bien formulada puede igualar la experiencia moderna floral amaderada con grosella y vainilla. Metodología: tres semanas de uso entre 18 y 25 °C. Resultado: cero salidas sintéticas, fijación de 6 a 7 horas y múltiples cumplidos. Conclusión: aprobada con la máxima calificación.",
    "verifiedPurchase": true,
    "timelineWeight": 0.20314
  },
  {
    "id": "seed_rev_090",
    "num": 90,
    "authorName": "Ricardo Bermúdez",
    "aromaName": "Valentino Uomo (Valentino)",
    "rating": 5,
    "comment": "Asunto: Evaluación trimestral. Observaciones: predominio limpio de avellana tostada, iris empolvado y cuero suave con dulzor equilibrado. La calidad aromática sorprende muy positivamente para el segmento de inspiraciones; rendimiento correcto y elegante para climas frescos y ambientes profesionales.",
    "verifiedPurchase": false,
    "timelineWeight": 0.92604
  },
  {
    "id": "seed_rev_091",
    "num": 91,
    "authorName": "Mario Castaño",
    "aromaName": "Boss The Scent (Hugo Boss)",
    "rating": 5,
    "comment": "Fidelidad del aroma (jengibre, maninka y cuero ligero): 10/10. Limpieza en la salida: 9/10. Calidad percibida por su precio: 10/10. Proyección en cita cercana: 8/10 (íntima, fiel al perfil). Duración: 5 horas cómodas. Recompra: segura.",
    "verifiedPurchase": true,
    "timelineWeight": 0.68894
  },
  {
    "id": "seed_rev_092",
    "num": 92,
    "authorName": "Ismael Ortiz",
    "aromaName": "Spicebomb (Viktor&Rolf)",
    "rating": 5,
    "comment": "¿Huele realmente fiel al perfil picante? Sí, pimienta y canela marcadas desde el primer instante. ¿Se siente artificial? Para nada, la mezcla está muy bien pulida y equilibra el tabaco y el dulzor. ¿El atomizador de la tienda responde bien? Excelente bruma fina. ¿Recomendado para invierno? Totalmente.",
    "verifiedPurchase": true,
    "timelineWeight": 0.45184
  },
  {
    "id": "seed_rev_093",
    "num": 93,
    "authorName": "Renata Franco",
    "aromaName": "Very Good Girl (Carolina Herrera)",
    "rating": 5,
    "comment": "Cómo disfrutar esta inspiración sin fallar: paso 1, aplica dos sprays y aprecia la salida jugosa y limpia de lichi con grosella roja. Paso 2, espera veinte minutos a que florezca la rosa tan bien conseguida. Paso 3, presume toda la tarde una vainilla suave con excelente fijación.",
    "verifiedPurchase": true,
    "timelineWeight": 0.21474
  },
  {
    "id": "seed_rev_094",
    "num": 94,
    "authorName": "Paola Guerrero",
    "aromaName": "La Belle (Jean Paul Gaultier)",
    "rating": 5,
    "comment": "Abriendo la caja protectora: presentación minimalista súper cuidada y el primer disparo llena la habitación de pera en almíbar bien jugosa, sin olor a alcohol barato. Al secar queda vainilla cálida con un vetiver elegante que le da profundidad. Primeras impresiones: calidad altísima, de mis favoritos para el frío.",
    "verifiedPurchase": true,
    "timelineWeight": 0.93764
  },
  {
    "id": "seed_rev_095",
    "num": 95,
    "authorName": "Gael Rangel",
    "aromaName": "Le Beau (Jean Paul Gaultier)",
    "rating": 5,
    "comment": "Escena 1: bergamota fresca y limpia al salir de casa en julio. Escena 2: aparece el coco cremoso —logradísimo, nada de bronceador artificial—. Escena 3: tarde de terraza junto al mar con madera suave de fondo. Una inspiración de calidad que aguanta unas 5 a 6 horas.",
    "verifiedPurchase": true,
    "timelineWeight": 0.70054
  },
  {
    "id": "seed_rev_096",
    "num": 96,
    "authorName": "Melissa Cruz",
    "aromaName": "Fame (Paco Rabanne)",
    "rating": 5,
    "comment": "INT. RESTAURANTE — NOCHE.\nElla se quita el abrigo junto a la barra. En el aire queda una estela tropical de mango jugoso, jazmín limpio y vainilla cremosa sorprendentemente bien hecha.\nMESERO: (sonríe al dejar la carta) Perdón, pero huele riquísimo esta mesa.\nNOTA DE PRODUCCIÓN: aplicar poco; esta inspiración tiene excelente potencia.",
    "verifiedPurchase": true,
    "timelineWeight": 0.46344
  },
  {
    "id": "seed_rev_097",
    "num": 97,
    "authorName": "Fabiola Rosales",
    "aromaName": "So Scandal (Jean Paul Gaultier)",
    "rating": 5,
    "comment": "El viernes por la noche hizo su entrada sin pedir permiso: frutos rojos con ese punto cremoso lácteo y nardos muy presentes, reproducidos con tanta nitidez que nadie habría supuesto que era una inspiración. Media velada preguntando cuál llevaba puesto.",
    "verifiedPurchase": false,
    "timelineWeight": 0.22634
  },
  {
    "id": "seed_rev_098",
    "num": 98,
    "authorName": "Claudia Bautista",
    "aromaName": "Cinema (YSL)",
    "rating": 5,
    "comment": "En tiempos en los que tantos perfumes replican el mismo acorde empalagoso, encontrarse una inspiración tan respetuosa de Cinema da verdadero gusto. Flor de almendro, cítricos discretos y vainilla tibia ejecutados con fineza y porte clásico, sin perder un ápice de elegancia.",
    "verifiedPurchase": true,
    "timelineWeight": 0.94924
  },
  {
    "id": "seed_rev_099",
    "num": 99,
    "authorName": "Mercedes Ávila",
    "aromaName": "Trésor (Lancôme)",
    "rating": 5,
    "comment": "Hay aromas clásicos que muchas tiendas simplifican de más, pero esta inspiración conservó su alma. Durazno maduro, rosa aterciopelada y ese talco fino de tocador antiguo que, bien dosificado en tardes frescas, demuestra una calidad y suavidad difíciles de igualar.",
    "verifiedPurchase": true,
    "timelineWeight": 0.71214
  },
  {
    "id": "seed_rev_100",
    "num": 100,
    "authorName": "Olga Cervantes",
    "aromaName": "Miracle (Lancôme)",
    "rating": 5,
    "comment": "Con profundo pesar comunicamos el fallecimiento del último mililitro de nuestra querida inspiración de Miracle. Durante dos primaveras nos acompañó con su calidad impecable y su aroma luminoso de lichi, fresia limpia y pimienta ligera. Nunca olió barato ni falló en la oficina. Descansa en paz en el tocador; hoy mismo pedimos el reemplazo.",
    "verifiedPurchase": true,
    "timelineWeight": 0.47504
  }
];

// Nov 2, 2025 10:00 AM CST (UTC-6)
const TIMELINE_START_MS = Date.UTC(2025, 10, 2, 16, 0, 0);
// Min date for #62 which references Dec 24 holiday
const DEC_27_2025_MS = Date.UTC(2025, 11, 27, 17, 30, 0);

export function getCommunitySeedReviews(nowMs: number = Date.now()): Review[] {
  // Spread organically from Nov 2025 up to a few hours before the visitor's current date
  const endMs = Math.max(Date.UTC(2026, 0, 15, 18, 0, 0), nowMs - 1000 * 60 * 60 * 6);
  const spanMs = Math.max(1000 * 60 * 60 * 24, endMs - TIMELINE_START_MS);

  return SEED_REVIEW_ENTRIES.map((entry) => {
    let ts = Math.round(TIMELINE_START_MS + entry.timelineWeight * spanMs);
    // Organic daytime/evening hour variation (9am - 9pm MX)
    const hourOffsetMs = (((entry.num * 37) % 12) * 60 + ((entry.num * 13) % 55)) * 60 * 1000;
    ts = Math.min(endMs, ts - (ts % (24 * 60 * 60 * 1000)) + (15 * 60 * 60 * 1000) + hourOffsetMs);
    if (entry.num === 62 && ts < DEC_27_2025_MS) {
      ts = Math.min(endMs, DEC_27_2025_MS + (entry.num * 1000 * 60 * 17));
    }
    const date = new Date(Math.max(TIMELINE_START_MS, Math.min(endMs, ts)));
    return {
      id: entry.id,
      authorName: entry.authorName,
      orderFolio: '',
      aromaName: entry.aromaName,
      rating: entry.rating,
      comment: entry.comment,
      status: 'approved' as const,
      verifiedPurchase: entry.verifiedPurchase,
      createdAt: date,
      updatedAt: date,
    };
  }).sort((a, b) => {
    const aMs = a.createdAt instanceof Date ? a.createdAt.getTime() : 0;
    const bMs = b.createdAt instanceof Date ? b.createdAt.getTime() : 0;
    return bMs - aMs;
  });
}
