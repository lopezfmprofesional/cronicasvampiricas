// Generador instantáneo de improvisación para Narradores (V5 / V20 / VDA20)

import { getEdition } from "./state.js";
import { escapeHtml } from "./utils.js";

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

const DATA = {
  modern: {
    firstNames: ["Elena", "Mateo", "Lucía", "Adrián", "Clara", "Hugo", "Nadia", "Óscar", "Irene", "Víctor", "Sofía", "Marcos", "Carmen", "Iván", "Paula", "Javier"],
    lastNames: ["Mendoza", "Salgado", "Navarro", "Iglesias", "Serrano", "Molina", "Pardo", "Benítez", "Cortés", "Galván", "Fuentes", "Ramos", "Delgado", "Vega"],
    nicknames: ["el Mudo", "la Sombra", "Siete Vidas", "Cuervo", "el Coleccionista", "Voz de Seda", "Media Noche", "el Cartero"],
    quirks: [
      "Fuma cigarrillos de clavo sin encenderlos.",
      "Habla siempre en voz baja y evita mirar los espejos.",
      "Lleva un anillo de plata antiguo que gira al mentir.",
      "Cicatriz fina sobre la ceja izquierda y mirada vigilante.",
      "Toma notas compulsivamente en una libreta negra.",
      "Olor tenue a lluvia, ozono o tinta fresca.",
      "Sonríe demasiado tarde cuando escucha una broma.",
      "Nunca da la espalda a la puerta de salida.",
    ],
    occupations: [
      "Taxista nocturno que conoce todos los callejones",
      "Recepcionista de hotel boutique con acceso a llaves maestras",
      "Periodista freelance obsesionado con desapariciones",
      "Enfermero del turno de noche en urgencias",
      "Abogado penalista con clientes turbios",
      "Dueño de un bar de jazz casi vacío",
      "Técnico de cámaras urbanas subcontratado",
      "Anticuario especializado en grabados ocultistas",
    ],
    preyProfiles: [
      "Ejecutivo estresado esperando un coche en la avenida (Colérica, Fugaz)",
      "Artista nocturno bebiendo solo en una terraza (Melancólica, Intensa)",
      "Universitaria animada saliendo de un concierto (Sanguínea, Fugaz)",
      "Guardia de almacén adormecido en su garita (Flemática, Despreciable)",
      "Música callejera en el metro con el alma en carne viva (Melancólica, Aguda)",
      "Boxeador amateur celebrando una pelea ilegal (Colérica, Intensa)",
    ],
    huntComplications: [
      "Una patrulla de policía aparca a 20 metros justo al terminar de alimentarte.",
      "Un testigo borra una foto en su móvil… o tal vez la acaba de enviar.",
      "La presa lleva un rastreador médico o un reloj inteligente que dispara una alerta.",
      "Un rival de otro clan reclama este coto de caza y aparece con dos ghouls.",
      "La víctima tiene un arma escondida o entra en pánico gritando.",
      "El olor de su sangre está mezclado con drogas fuertes (alucinaciones o letargo).",
    ],
    rumors: [
      "El Sheriff ha cerrado dos clubes del puerto sin dar explicaciones al Elíseo.",
      "Se rumorea que un antiguo acaba de despertar en el subsuelo del casco viejo.",
      "Alguien está pagando Prestaciones Menores a cambio de grabaciones de cámaras de tráfico.",
      "Un grupo de Sangre Débil vende una fórmula que engaña a las cámaras térmicas.",
      "La Arpía ha prometido destruir públicamente al próximo que viole la etiqueta.",
      "Una célula de cazadores pregunta en las morgues por cadáveres sin sangre.",
    ],
    hooks: [
      "Un mensajero entrega un sobre con un sello roto y una dirección sin nombre.",
      "Una Piedra de Toque llama asustada: alguien la está siguiendo desde ayer.",
      "Un apagón total golpea tres manzanas justo durante el trato.",
      "Aparece un ghoul herido en la puerta del refugio susurrando el nombre del Príncipe.",
      "Un vídeo de 9 segundos empieza a viralizarse en un foro privado antes de medianoche.",
      "Suena un teléfono público antiguo con el mensaje: «Sabemos dónde duermes».",
    ],
  },
  medieval: {
    firstNames: ["Rodrigo", "Beatriz", "Gonzalo", "Aldonza", "Sancho", "Urraca", "Alfonso", "Guiomar", "Martín", "Inés", "Raimundo", "Leonor", "Álvaro", "Jimena", "Bernardo", "Elvira"],
    lastNames: ["de Toledo", "de Zamora", "de León", "de Burgos", "de Segovia", "de Ávila", "de Cuenca", "de Córdoba", "de Soria", "de Palencia", "del Monte", "de la Vega"],
    nicknames: ["el Tuerto", "Mano Negra", "el Peregrino", "la Viuda", "el Cronista", "Lengua de Plata", "el Cenizas", "el Escudero"],
    quirks: [
      "Lleva siempre un rosario gastado enredado en la muñeca.",
      "Cojea levemente de una vieja herida de lanza.",
      "Su capa huele a incienso, ceniza y tierra húmeda.",
      "Nunca acepta pan ni sal fuera de su propio techo.",
      "Tiene dedos manchados de tinta o de cera de sello.",
      "Escupe al suelo cada vez que escucha el nombre del obispo.",
      "Guarda un relicario vacío colgado al cuello.",
      "Susurra oraciones en latín cuando se pone nervioso.",
    ],
    occupations: [
      "Posadero que escucha secretos de caballeros y bandidos",
      "Monje copista con acceso al archivo de la abadía",
      "Mercader de lana con rutas nocturnas entre feudos",
      "Sepulturero que vende cadáveres frescos a ocultistas",
      "Herbolaria respetada y temida por los aldeanos",
      "Capellán de un señor menor cargado de deudas",
      "Herrero que trabaja hasta tarde tras la muralla",
      "Trovador ambulante que porta cartas lacradas",
    ],
    preyProfiles: [
      "Mercenario borracho jugando a los dados en la posada (Colérica)",
      "Peregrino agotado rezando solo en la capilla lateral (Melancólica)",
      "Criado joven llevando jarras de vino a las murallas (Flemática)",
      "Noble menor cortejando en los jardines del castillo (Sanguínea)",
      "Centinela temeroso mirando hacia el bosque oscuro (Melancólica)",
      "Buhonero con olor a pólvora y especias lejanas (Colérica)",
    ],
    huntComplications: [
      "Un perro empieza a aullar sin parar y despierta a la ronda de guardia.",
      "El tañido de campanas a maitines anuncia un grupo de monjes con antorchas.",
      "La presa lleva una pequeña cruz de hierro y muestra devoción genuina.",
      "Un hombre de armas reconoce el blasón o el rostro de uno de los PJs.",
      "Otro cainita reclama el feudo y exige una deuda de sangre por la presa.",
      "Lluvia torrencial convierte la calle en barro y apaga las antorchas cercanas.",
    ],
    rumors: [
      "El obispo ha convocado a tres emisarios silenciosos venidos de Roma.",
      "Un Capadocio busca comprar acceso a las catacumbas bajo la catedral.",
      "Dos barones Lasombra y Ventrue se disputan el puente viejo desde el solsticio.",
      "En las aldeas dicen que un lobo gigante mató a una patrulla de arqueros.",
      "Un relicario supuestamente santo se subastará mañana en la corte nocturna.",
      "Un Assamita ha sido visto en el mercado preguntando por un chiquillo exiliado.",
    ],
    hooks: [
      "Un caballo sin jinete llega a la puerta con una carta ensangrentada en la silla.",
      "Un campesino moribundo acusa al PJ de ser un demonio frente al alcalde.",
      "Las campanas de la iglesia doblan a muerto… por alguien que todavía camina.",
      "Un enviado del señor feudal exige tributo de sangre antes del próximo cuarto creciente.",
      "Encuentran un cuerpo seco y una moneda de oro desconocida en la posada.",
      "El fuego consume el archivo del monasterio durante la medianoche.",
    ],
  },
};

let sessionHistory = [];

function generate(kind, edition) {
  const bucket = edition === "VDA20" ? DATA.medieval : DATA.modern;
  if (kind === "npc") {
    const name = `${pick(bucket.firstNames)} ${pick(bucket.lastNames)} («${pick(bucket.nicknames)}»)`;
    return {
      kindLabel: "PNJ improvisado",
      title: name,
      text: `${pick(bucket.occupations)}. Rasgo: ${pick(bucket.quirks)}`,
      category: "Punto Clave",
    };
  }
  if (kind === "prey") {
    return {
      kindLabel: edition === "V5" ? "Presa y Resonancia" : "Presa nocturna",
      title: edition === "V5" ? "Presa con Resonancia" : "Presa disponible",
      text: pick(bucket.preyProfiles),
      category: "Punto Clave",
    };
  }
  if (kind === "hunt") {
    return {
      kindLabel: "Complicación de Caza",
      title: "Contratiempo al cazar",
      text: pick(bucket.huntComplications),
      category: "Pista",
    };
  }
  if (kind === "rumor") {
    return {
      kindLabel: edition === "VDA20" ? "Rumor de la Corte" : "Rumor del Elíseo",
      title: "Murmullo en la noche",
      text: pick(bucket.rumors),
      category: "Secreto",
    };
  }
  return {
    kindLabel: "Gancho / Giro",
    title: "Evento nocturno",
    text: pick(bucket.hooks),
    category: "Punto Clave",
  };
}

export function openGeneratorModal(ctx) {
  const edition = getEdition();

  const render = (root) => {
    const histHtml = sessionHistory.length
      ? sessionHistory.map((item, idx) => `
          <div class="card" style="padding:10px 13px;display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap">
            <div style="min-width:0;flex:1">
              <div class="badges" style="margin-bottom:3px">
                <span class="badge badge-gold">${escapeHtml(item.kindLabel)}</span>
              </div>
              <strong style="font-size:0.9rem">${escapeHtml(item.title)}</strong>
              <div class="soft" style="font-size:0.82rem;margin-top:2px">${escapeHtml(item.text)}</div>
            </div>
            <button type="button" class="btn btn-xs" data-save-gen="${idx}" title="Guardar en Puntos Clave">+ Punto Clave</button>
          </div>`).join("")
      : `<div class="empty-state" style="padding:20px"><p>Pulsa un botón arriba para generar nombres, presas, rumores o giros al vuelo.</p></div>`;

    root.innerHTML = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">
        <button type="button" class="btn btn-sm btn-crimson" data-gen="npc">👤 PNJ al vuelo</button>
        <button type="button" class="btn btn-sm btn-gold" data-gen="prey">🩸 Presa${edition === "V5" ? " / Resonancia" : ""}</button>
        <button type="button" class="btn btn-sm" data-gen="hunt">⚠ Complicación de caza</button>
        <button type="button" class="btn btn-sm" data-gen="rumor">🗣 Rumor ${edition === "VDA20" ? "de Corte" : "del Elíseo"}</button>
        <button type="button" class="btn btn-sm" data-gen="hook">⚡ Gancho / Giro</button>
        ${sessionHistory.length ? `<button type="button" class="btn btn-sm btn-ghost" id="gen-clear">Limpiar</button>` : ""}
      </div>
      <div style="display:flex;flex-direction:column;gap:8px;max-height:56vh;overflow-y:auto">
        ${histHtml}
      </div>`;

    root.querySelectorAll("[data-gen]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sessionHistory.unshift(generate(btn.dataset.gen, edition));
        if (sessionHistory.length > 20) sessionHistory.pop();
        render(root);
      });
    });

    root.querySelector("#gen-clear")?.addEventListener("click", () => {
      sessionHistory = [];
      render(root);
    });

    root.querySelectorAll("[data-save-gen]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const item = sessionHistory[Number(btn.dataset.saveGen)];
        if (!item) return;
        try {
          await ctx.api.createKeyPoint(ctx.state.activeChronicleId, {
            category: item.category,
            title: item.title,
            description: item.text,
            visibility: "Oculto",
            importance: "Media",
            is_secret: true,
          });
          await ctx.reloadOverview();
          ctx.updateBadges();
          ctx.showToast("Guardado en Puntos Clave (secreto).", "success");
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
    });
  };

  ctx.openModal(`Generador de improvisación (${edition === "VDA20" ? "Medieval" : "Moderno"})`, "", {
    onMount: (root) => render(root),
  });
}
