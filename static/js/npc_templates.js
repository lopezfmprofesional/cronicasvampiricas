// Catálogo completo de antagonistas genéricos («masillas») y PNJs rápidos (V5 / V20 / VDA20)

import { escapeHtml, roleLabel, threatBadgeClass } from "./utils.js";
import { getEdition } from "./state.js";

export const TEMPLATE_CATEGORIES = [
  "★ Mis plantillas",
  "Mortales y Fuerzas",
  "Vástagos",
  "Sobrenaturales",
  "Animales y Bestias",
];

export async function saveCharacterAsTemplate(ctx, ch) {
  const edition = getEdition();
  const defaultName = ch.name || "Plantilla sin nombre";
  const name = prompt(`Guardar "${defaultName}" como plantilla reutilizable (${edition}):`, defaultName);
  if (!name || !name.trim()) return;

  const template = {
    role: ch.role === "pc" ? "npc" : (ch.role || "npc"),
    clan: ch.clan || "",
    sect: ch.sect || "",
    generation: ch.generation || "",
    threat_level: ch.threat_level || "Media",
    concept: ch.concept || "",
    health_max: ch.health_max || 7,
    willpower_max: ch.willpower_max || 6,
    hunger: ch.hunger ?? 0,
    blood_potency: ch.blood_potency ?? 1,
    blood_pool: ch.blood_pool ?? 10,
    blood_pool_max: ch.blood_pool_max ?? 10,
    humanity: ch.humanity ?? 7,
    quick_pool: ch.quick_pool || 5,
    general_difficulty: ch.general_difficulty || 3,
    disciplines: Array.isArray(ch.disciplines) ? ch.disciplines : [],
    traits: ch.traits || {},
    motivations: ch.motivations || "",
    notes: ch.notes || "",
  };
  try {
    await ctx.api.createTemplate({
      name: name.trim(),
      edition,
      category: "★ Mis plantillas",
      template,
    });
    ctx.showToast(`Plantilla «${name.trim()}» guardada.`, "success");
  } catch (err) {
    ctx.showToast(err.message, "error");
  }
}

const NAMES_MODERN = [
  "Adrián Salgado", "Lucía Navarro", "Héctor Molina", "Marta Iglesias",
  "Diego Serrano", "Nadia Benítez", "Rubén Castells", "Sofía Pardo",
  "Óscar Fuentes", "Beatriz León", "Iván Cortés", "Irene Galván",
  "Raúl Prieto", "Carmen Vega", "Víctor Alonso", "Alicia Mora",
];

const NAMES_MEDIEVAL = [
  "Rodrigo de Alarcón", "Beatriz de Zamora", "Fray Martín de Burgos", "Alfonso de León",
  "Aldonza de Toledo", "Sancho el Tuerto", "Doña Urraca de Toro", "Mateo de Segovia",
  "Guiomar de Córdoba", "Bernardo de Montesa", "Inés de Palencia", "Raimundo el Rojo",
  "Gonzalo de Ávila", "Leonor de Cuenca", "Álvaro de Burgos", "Jimena de Soria",
];

export function pickRandomName(edition = "V5") {
  const pool = edition === "VDA20" ? NAMES_MEDIEVAL : NAMES_MODERN;
  return pool[Math.floor(Math.random() * pool.length)];
}

export const NPC_TEMPLATES = {
  V5: [
    // --- Mortales y Fuerzas ---
    {
      id: "v5_security",
      category: "Mortales y Fuerzas",
      label: "Guardia de seguridad",
      role: "antagonist",
      clan: "Mortal / SI",
      sect: "Mortal",
      generation: "Mortal",
      threat_level: "Baja",
      concept: "Vigilante privado con porra, linterna y radio",
      health_max: 5, willpower_max: 4, hunger: 0, blood_potency: 0, humanity: 7,
      quick_pool: 4, general_difficulty: 2,
      disciplines: [],
      traits: {
        attributes: { Fuerza: 2, Destreza: 2, Resistencia: 2, Carisma: 2, Manipulación: 2, Compostura: 2, Inteligencia: 2, Astucia: 2, Resolución: 2 },
        skills: { Pelea: 2, "Armas Cuerpo a Cuerpo": 2, Atletismo: 1, Consciencia: 2, Intimidación: 1 },
      },
      motivations: "Vigilar la entrada, dar el alto y avisar a la policía si hay problemas.",
      notes: "Equipo: porra (+1 daño sup.), linterna, walkie. Huye si ve poderes evidentes.",
    },
    {
      id: "v5_police",
      category: "Mortales y Fuerzas",
      label: "Policía de patrulla",
      role: "npc",
      clan: "Mortal / SI",
      sect: "Mortal",
      generation: "Mortal",
      threat_level: "Baja",
      concept: "Agente armado con chaleco ligero y radio",
      health_max: 5, willpower_max: 5, hunger: 0, blood_potency: 0, humanity: 7,
      quick_pool: 5, general_difficulty: 2,
      disciplines: [],
      traits: {
        attributes: { Fuerza: 3, Destreza: 2, Resistencia: 3, Carisma: 2, Manipulación: 2, Compostura: 3, Inteligencia: 2, Astucia: 3, Resolución: 3 },
        skills: { "Armas de Fuego": 2, Pelea: 2, Atletismo: 2, Consciencia: 2, Conducir: 2, Intimidación: 2, Investigación: 1 },
      },
      motivations: "Mantener el orden y pedir refuerzos si algo no cuadra.",
      notes: "Equipo: pistola 9 mm (+2 sup.), esposas, chaleco antibalas (2).",
    },
    {
      id: "v5_thug_mortal",
      category: "Mortales y Fuerzas",
      label: "Matón callejero",
      role: "antagonist",
      clan: "Mortal / SI",
      sect: "Mortal",
      generation: "Mortal",
      threat_level: "Baja",
      concept: "Bruto de callejón armado con navaja o bate",
      health_max: 5, willpower_max: 4, hunger: 0, blood_potency: 0, humanity: 6,
      quick_pool: 5, general_difficulty: 2,
      disciplines: [],
      traits: {
        attributes: { Fuerza: 3, Destreza: 2, Resistencia: 3, Carisma: 2, Manipulación: 2, Compostura: 2, Inteligencia: 1, Astucia: 2, Resolución: 2 },
        skills: { Pelea: 2, "Armas Cuerpo a Cuerpo": 2, Atletismo: 2, Callejeo: 2, Intimidación: 2, Latrocinio: 1 },
      },
      motivations: "Intimidar, cobrar dinero o defender su esquina.",
      notes: "Equipo: navaja (+2 daño) o bate (+2 daño). Fácil de asustar en grupo reducido.",
    },
    {
      id: "v5_si_agent",
      category: "Mortales y Fuerzas",
      label: "Agente de la Segunda Inquisición",
      role: "antagonist",
      clan: "Mortal / SI",
      sect: "Segunda Inquisición",
      generation: "Mortal",
      threat_level: "Alta",
      concept: "Operativo entrenado con equipo térmico y munición incendiaria",
      health_max: 7, willpower_max: 7, hunger: 0, blood_potency: 0, humanity: 6,
      quick_pool: 7, general_difficulty: 4,
      disciplines: [{ name: "Táctica / Equipo Térmico", level: 3 }],
      traits: {
        attributes: { Fuerza: 3, Destreza: 3, Resistencia: 3, Carisma: 2, Manipulación: 2, Compostura: 4, Inteligencia: 3, Astucia: 4, Resolución: 4 },
        skills: { "Armas de Fuego": 4, Pelea: 3, Atletismo: 3, Sigilo: 3, Consciencia: 3, Tecnología: 2, Investigación: 3 },
      },
      motivations: "Identificar y purgar cuerpos en blanco sin exponer la operación.",
      notes: "Equipo: fusil con aliento de dragón (agravado fuego), gafas térmicas, chaleco (4).",
    },
    {
      id: "v5_hunter_faith",
      category: "Mortales y Fuerzas",
      label: "Cazador con Fe",
      role: "antagonist",
      clan: "Mortal / SI",
      sect: "Segunda Inquisición",
      generation: "Mortal",
      threat_level: "Media",
      concept: "Fanático mortal resistente al control mental",
      health_max: 6, willpower_max: 8, hunger: 0, blood_potency: 0, humanity: 8,
      quick_pool: 6, general_difficulty: 3,
      disciplines: [{ name: "Fe Verdadera", level: 2 }],
      traits: {
        attributes: { Fuerza: 2, Destreza: 2, Resistencia: 3, Carisma: 3, Manipulación: 2, Compostura: 4, Inteligencia: 3, Astucia: 3, Resolución: 5 },
        skills: { "Armas Cuerpo a Cuerpo": 2, "Armas de Fuego": 2, Ocultismo: 3, Investigación: 2, Intimidación: 2, Consciencia: 3 },
      },
      motivations: "Proteger a los inocentes y expulsar al mal con su símbolo sagrado.",
      notes: "Fe Verdadera: dificulta Presencia/Dominación y puede obligar a retroceder.",
    },
    // --- Vástagos ---
    {
      id: "v5_ghoul",
      category: "Vástagos",
      label: "Ghoul guardaespaldas",
      role: "antagonist",
      clan: "Ghoul",
      sect: "Camarilla",
      generation: "Ghoul",
      threat_level: "Media",
      concept: "Ejecutor leal alimentado con Vitae",
      health_max: 6, willpower_max: 5, hunger: 0, blood_potency: 0, humanity: 6,
      quick_pool: 6, general_difficulty: 3,
      disciplines: [{ name: "Potencia", level: 1 }],
      traits: {
        attributes: { Fuerza: 4, Destreza: 3, Resistencia: 3, Carisma: 2, Manipulación: 2, Compostura: 2, Inteligencia: 2, Astucia: 3, Resolución: 3 },
        skills: { Pelea: 3, "Armas Cuerpo a Cuerpo": 3, "Armas de Fuego": 2, Atletismo: 2, Intimidación: 3, Conducir: 2 },
      },
      motivations: "Proteger a su amo y ganar el siguiente sorbo de sangre.",
      notes: "Puede sanar daño superficial rápido con la vitae de su domitor.",
    },
    {
      id: "v5_thinblood",
      category: "Vástagos",
      label: "Sangre Débil",
      role: "antagonist",
      clan: "Sangre Débil",
      sect: "Independiente",
      generation: "14.ª",
      threat_level: "Baja",
      concept: "Superviviente recién abrazado con alquimia improvisada",
      health_max: 5, willpower_max: 5, hunger: 2, blood_potency: 0, humanity: 7,
      quick_pool: 5, general_difficulty: 2,
      disciplines: [{ name: "Alquimia de Sangre Débil", level: 1 }],
      traits: {
        attributes: { Fuerza: 2, Destreza: 3, Resistencia: 2, Carisma: 2, Manipulación: 2, Compostura: 2, Inteligencia: 3, Astucia: 3, Resolución: 2 },
        skills: { Atletismo: 2, Sigilo: 2, Callejeo: 3, Pelea: 1, Latrocinio: 2, Ciencia: 1 },
      },
      motivations: "Sobrevivir sin llamar la atención del Sheriff ni la SI.",
      notes: "Recibe daño como mortal en muchas situaciones; el sol tarda más en quemarlo.",
    },
    {
      id: "v5_vamp_young",
      category: "Vástagos",
      label: "Vampiro joven (Neonato)",
      role: "antagonist",
      clan: "Brujah",
      sect: "Anarquista",
      generation: "12.ª",
      threat_level: "Media",
      concept: "Vástago recién establecido, impulsivo y peligroso",
      health_max: 6, willpower_max: 6, hunger: 2, blood_potency: 1, humanity: 7,
      quick_pool: 6, general_difficulty: 3,
      disciplines: [{ name: "Celeridad", level: 2 }, { name: "Potencia", level: 1 }, { name: "Presencia", level: 1 }],
      traits: {
        attributes: { Fuerza: 3, Destreza: 3, Resistencia: 3, Carisma: 3, Manipulación: 2, Compostura: 2, Inteligencia: 2, Astucia: 3, Resolución: 3 },
        skills: { Pelea: 3, Atletismo: 3, Callejeo: 2, Intimidación: 2, Sigilo: 2, Conducir: 2 },
      },
      motivations: "Imponerse en su territorio y demostrar su valía.",
      notes: "Suele subestimar a enemigos organizados o al fuego.",
    },
    {
      id: "v5_vamp_ancilla",
      category: "Vástagos",
      label: "Vampiro veterano (Ancilla)",
      role: "antagonist",
      clan: "Ventrue",
      sect: "Camarilla",
      generation: "10.ª",
      threat_level: "Alta",
      concept: "Depredador experimentado con siglo y medio de intrigas",
      health_max: 8, willpower_max: 7, hunger: 1, blood_potency: 2, humanity: 6,
      quick_pool: 8, general_difficulty: 4,
      disciplines: [{ name: "Dominación", level: 3 }, { name: "Fortaleza", level: 3 }, { name: "Presencia", level: 2 }],
      traits: {
        attributes: { Fuerza: 3, Destreza: 3, Resistencia: 4, Carisma: 4, Manipulación: 4, Compostura: 3, Inteligencia: 3, Astucia: 4, Resolución: 4 },
        skills: { Etiqueta: 3, Liderazgo: 3, Persuasión: 3, Subterfugio: 3, Política: 3, Pelea: 2, "Armas Cuerpo a Cuerpo": 2 },
      },
      motivations: "Proteger su dominio y usar a otros como peones.",
      notes: "Suele ir acompañado de 1–2 ghouls. Evita el combate directo salvo con ventaja.",
    },
    {
      id: "v5_vamp_elder",
      category: "Vástagos",
      label: "Vampiro antiguo",
      role: "antagonist",
      clan: "Lasombra",
      sect: "Camarilla",
      generation: "7.ª",
      threat_level: "Extrema",
      concept: "Monstruo secular con sangre espesa y poder aplastante",
      health_max: 10, willpower_max: 9, hunger: 2, blood_potency: 4, humanity: 4,
      quick_pool: 10, general_difficulty: 6,
      disciplines: [{ name: "Olvido", level: 5 }, { name: "Dominación", level: 4 }, { name: "Potencia", level: 4 }, { name: "Fortaleza", level: 3 }],
      traits: {
        attributes: { Fuerza: 4, Destreza: 4, Resistencia: 5, Carisma: 4, Manipulación: 5, Compostura: 5, Inteligencia: 4, Astucia: 4, Resolución: 5 },
        skills: { "Armas Cuerpo a Cuerpo": 4, Pelea: 4, Intimidación: 5, Política: 5, Ocultismo: 4, Etiqueta: 4, Subterfugio: 4 },
      },
      motivations: "Asegurar su supervivencia en la Jyhad a cualquier precio.",
      notes: "Peligro letal para una coterie joven: puede anular grupos enteros con Disciplinas.",
    },
    {
      id: "v5_harpy",
      category: "Vástagos",
      label: "Arpía / Cortesano del Elíseo",
      role: "npc",
      clan: "Toreador",
      sect: "Camarilla",
      generation: "10.ª",
      threat_level: "Media",
      concept: "Cronista implacable de favores y humillaciones",
      health_max: 6, willpower_max: 7, hunger: 1, blood_potency: 2, humanity: 6,
      quick_pool: 7, general_difficulty: 4,
      disciplines: [{ name: "Presencia", level: 3 }, { name: "Auspex", level: 2 }],
      traits: {
        attributes: { Fuerza: 2, Destreza: 3, Resistencia: 2, Carisma: 4, Manipulación: 4, Compostura: 3, Inteligencia: 3, Astucia: 3, Resolución: 3 },
        skills: { Etiqueta: 4, Persuasión: 3, Subterfugio: 3, Perspicacia: 3, Política: 3, Interpretación: 2 },
      },
      motivations: "Acumular deudas y arruinar la reputación de quien altere el Elíseo.",
      notes: "Su arma es el estatus y las Prestaciones.",
    },
    // --- Sobrenaturales ---
    {
      id: "v5_werewolf_young",
      category: "Sobrenaturales",
      label: "Hombre lobo joven (Garou)",
      role: "antagonist",
      clan: "Desconocido",
      sect: "Independiente",
      generation: "Garou",
      threat_level: "Alta",
      concept: "Cachorro recién transformado impulsado por la Rabia",
      health_max: 9, willpower_max: 6, hunger: 0, blood_potency: 0, humanity: 6,
      quick_pool: 8, general_difficulty: 4,
      disciplines: [{ name: "Garras y Furia (Garou)", level: 3 }],
      traits: {
        attributes: { Fuerza: 5, Destreza: 4, Resistencia: 4, Carisma: 2, Manipulación: 2, Compostura: 2, Inteligencia: 2, Astucia: 3, Resolución: 3 },
        skills: { Pelea: 4, Atletismo: 4, Supervivencia: 3, Consciencia: 3, Intimidación: 3, Sigilo: 2 },
      },
      motivations: "Cazar sanguijuelas que profanen su territorio salvaje.",
      notes: "Regenera 1 daño superficial por turno. Garras causan daño agravado. Vulnerable a la plata.",
    },
    {
      id: "v5_werewolf_elder",
      category: "Sobrenaturales",
      label: "Hombre lobo veterano",
      role: "antagonist",
      clan: "Desconocido",
      sect: "Independiente",
      generation: "Garou",
      threat_level: "Extrema",
      concept: "Guerrero alfa imparable en forma Crinos",
      health_max: 12, willpower_max: 8, hunger: 0, blood_potency: 0, humanity: 6,
      quick_pool: 11, general_difficulty: 6,
      disciplines: [{ name: "Garras y Dones (Alfa)", level: 5 }],
      traits: {
        attributes: { Fuerza: 5, Destreza: 5, Resistencia: 5, Carisma: 3, Manipulación: 2, Compostura: 3, Inteligencia: 3, Astucia: 4, Resolución: 4 },
        skills: { Pelea: 5, Atletismo: 5, Supervivencia: 4, Consciencia: 4, Intimidación: 5, Sigilo: 3 },
      },
      motivations: "Exterminar la plaga vampírica sin negociación posible.",
      notes: "Regenera 2 sup./turno, ataque múltiple y daño agravado (+3). Huir suele ser la única opción.",
    },
    {
      id: "v5_wraith",
      category: "Sobrenaturales",
      label: "Espectro / Fantasma",
      role: "antagonist",
      clan: "Desconocido",
      sect: "Independiente",
      generation: "Espectro",
      threat_level: "Media",
      concept: "Espíritu rencoroso atado a un objeto o lugar",
      health_max: 6, willpower_max: 7, hunger: 0, blood_potency: 0, humanity: 5,
      quick_pool: 6, general_difficulty: 3,
      disciplines: [{ name: "Manifestación / Poltergeist", level: 3 }],
      traits: {
        attributes: { Fuerza: 2, Destreza: 3, Resistencia: 3, Carisma: 2, Manipulación: 3, Compostura: 2, Inteligencia: 2, Astucia: 3, Resolución: 4 },
        skills: { Intimidación: 4, Sigilo: 4, Consciencia: 3, Ocultismo: 3, Pelea: 2 },
      },
      motivations: "Vengar su muerte o proteger su grillete.",
      notes: "Inmune a ataques físicos normales; vulnerable a Olvido, Auspex y destrucción de su grillete.",
    },
  ],

  V20: [
    // --- Mortales y Fuerzas ---
    {
      id: "v20_security",
      category: "Mortales y Fuerzas",
      label: "Guardia de seguridad",
      role: "antagonist",
      clan: "Mortal / SI",
      sect: "Mortal",
      generation: "Mortal",
      threat_level: "Baja",
      concept: "Vigilante nocturno armado con porra y linterna",
      health_max: 7, willpower_max: 4, blood_pool: 10, blood_pool_max: 10, humanity: 7,
      quick_pool: 4,
      disciplines: [],
      traits: {
        attributes: { Fuerza: 2, Destreza: 2, Resistencia: 2, Carisma: 2, Manipulación: 2, Apariencia: 2, Percepción: 2, Inteligencia: 2, Astucia: 2 },
        skills: { Pelea: 2, "Armas Cuerpo a Cuerpo": 2, Alerta: 2, Intimidación: 1 },
        virtues: { "Conciencia / Convicción": 3, "Autocontrol / Instinto": 3, Coraje: 2 },
      },
      motivations: "Acabar su turno y llamar a la policía si ve violencia.",
      notes: "Equipo: porra (Fue+1 contundente), radio, linterna.",
    },
    {
      id: "v20_swat",
      category: "Mortales y Fuerzas",
      label: "Policía / Equipo táctico SWAT",
      role: "antagonist",
      clan: "Mortal / SI",
      sect: "Mortal",
      generation: "Mortal",
      threat_level: "Media",
      concept: "Agente de asalto con armadura y arma larga",
      health_max: 7, willpower_max: 6, blood_pool: 10, blood_pool_max: 10, humanity: 7,
      quick_pool: 6,
      disciplines: [],
      traits: {
        attributes: { Fuerza: 3, Destreza: 3, Resistencia: 3, Carisma: 2, Manipulación: 2, Apariencia: 2, Percepción: 3, Inteligencia: 2, Astucia: 3 },
        skills: { "Armas de Fuego": 3, Pelea: 3, Atletismo: 3, Alerta: 3, Sigilo: 2, Intimidación: 2 },
        virtues: { "Conciencia / Convicción": 3, "Autocontrol / Instinto": 3, Coraje: 4 },
      },
      motivations: "Neutralizar amenazas armadas con disciplina táctica.",
      notes: "Equipo: subfusil/escopeta, chaleco táctico (+3 absorción), cegadoras.",
    },
    {
      id: "v20_thug",
      category: "Mortales y Fuerzas",
      label: "Matón callejero",
      role: "antagonist",
      clan: "Mortal / SI",
      sect: "Mortal",
      generation: "Mortal",
      threat_level: "Baja",
      concept: "Delincuente armado con navaja o pistola barata",
      health_max: 7, willpower_max: 4, blood_pool: 10, blood_pool_max: 10, humanity: 5,
      quick_pool: 5,
      disciplines: [],
      traits: {
        attributes: { Fuerza: 3, Destreza: 2, Resistencia: 3, Carisma: 2, Manipulación: 2, Apariencia: 2, Percepción: 2, Inteligencia: 2, Astucia: 2 },
        skills: { Pelea: 2, "Armas Cuerpo a Cuerpo": 2, "Armas de Fuego": 1, Callejeo: 2, Intimidación: 2 },
        virtues: { "Conciencia / Convicción": 2, "Autocontrol / Instinto": 2, Coraje: 3 },
      },
      motivations: "Dinero rápido y respeto en su barrio.",
      notes: "Equipo: navaja (Fue+1 letal) o revólver calibre .38.",
    },
    {
      id: "v20_hunter",
      category: "Mortales y Fuerzas",
      label: "Cazador / Inquisidor moderno",
      role: "antagonist",
      clan: "Mortal / SI",
      sect: "Segunda Inquisición",
      generation: "Mortal",
      threat_level: "Alta",
      concept: "Cazador de monstruos con Fe Verdadera y escopeta incendiaria",
      health_max: 7, willpower_max: 8, blood_pool: 10, blood_pool_max: 10, humanity: 8,
      quick_pool: 7,
      disciplines: [{ name: "Fe Verdadera", level: 2 }],
      traits: {
        attributes: { Fuerza: 3, Destreza: 3, Resistencia: 3, Carisma: 3, Manipulación: 2, Apariencia: 2, Percepción: 4, Inteligencia: 3, Astucia: 4 },
        skills: { "Armas de Fuego": 3, "Armas Cuerpo a Cuerpo": 3, Investigación: 3, Ocultismo: 3, Alerta: 3, Intimidación: 2 },
        virtues: { "Conciencia / Convicción": 4, "Autocontrol / Instinto": 4, Coraje: 5 },
      },
      motivations: "Destruir a los no-muertos cueste lo que cueste.",
      notes: "Estacas, agua bendita, escopeta de cartuchos incendiarios (agravado).",
    },
    // --- Vástagos ---
    {
      id: "v20_ghoul",
      category: "Vástagos",
      label: "Ghoul guardaespaldas",
      role: "antagonist",
      clan: "Ghoul",
      sect: "Camarilla",
      generation: "Ghoul",
      threat_level: "Media",
      concept: "Escolta con Potencia y lealtad vinculada",
      health_max: 7, willpower_max: 6, blood_pool: 2, blood_pool_max: 10, humanity: 6,
      quick_pool: 6,
      disciplines: [{ name: "Potencia", level: 1 }, { name: "Fortaleza", level: 1 }],
      traits: {
        attributes: { Fuerza: 4, Destreza: 3, Resistencia: 3, Carisma: 2, Manipulación: 2, Apariencia: 2, Percepción: 3, Inteligencia: 2, Astucia: 3 },
        skills: { Pelea: 3, "Armas de Fuego": 3, "Armas Cuerpo a Cuerpo": 2, Alerta: 2, Intimidación: 2 },
        virtues: { "Conciencia / Convicción": 2, "Autocontrol / Instinto": 3, Coraje: 4 },
      },
      motivations: "Proteger el refugio de su domitor a toda costa.",
      notes: "1 éxito automático en Fuerza por Potencia; absorbe letal con Fortaleza.",
    },
    {
      id: "v20_vamp_young",
      category: "Vástagos",
      label: "Vampiro joven (Neonato)",
      role: "antagonist",
      clan: "Brujah",
      sect: "Camarilla",
      generation: "12.ª",
      threat_level: "Media",
      concept: "Neonato impetuoso con Disciplinas físicas básicas",
      health_max: 7, willpower_max: 6, blood_pool: 10, blood_pool_max: 11, humanity: 6,
      quick_pool: 6,
      disciplines: [{ name: "Celeridad", level: 1 }, { name: "Potencia", level: 2 }, { name: "Presencia", level: 1 }],
      traits: {
        attributes: { Fuerza: 3, Destreza: 3, Resistencia: 3, Carisma: 3, Manipulación: 2, Apariencia: 2, Percepción: 3, Inteligencia: 2, Astucia: 3 },
        skills: { Pelea: 3, Atletismo: 2, "Armas Cuerpo a Cuerpo": 2, Callejeo: 2, Intimidación: 2, Sigilo: 2 },
        virtues: { "Conciencia / Convicción": 3, "Autocontrol / Instinto": 3, Coraje: 3 },
      },
      motivations: "Ganarse un nombre y sobrevivir en la noche.",
      notes: "1 acción extra por Celeridad (1 Sangre).",
    },
    {
      id: "v20_vamp_ancilla",
      category: "Vástagos",
      label: "Vampiro veterano (Ancilla)",
      role: "antagonist",
      clan: "Ventrue",
      sect: "Camarilla",
      generation: "9.ª",
      threat_level: "Alta",
      concept: "Noble nocturno curtido en la Jyhad",
      health_max: 7, willpower_max: 8, blood_pool: 13, blood_pool_max: 14, humanity: 5,
      quick_pool: 8,
      disciplines: [{ name: "Dominación", level: 3 }, { name: "Presencia", level: 3 }, { name: "Fortaleza", level: 2 }],
      traits: {
        attributes: { Fuerza: 3, Destreza: 3, Resistencia: 4, Carisma: 4, Manipulación: 4, Apariencia: 3, Percepción: 3, Inteligencia: 4, Astucia: 4 },
        skills: { Etiqueta: 4, Liderazgo: 3, Subterfugio: 3, Política: 4, Finanzas: 3, Intimidación: 3, Pelea: 2 },
        virtues: { "Conciencia / Convicción": 2, "Autocontrol / Instinto": 4, Coraje: 4 },
      },
      motivations: "Asegurar un puesto en la Primogenitura.",
      notes: "Absorbe daño agravado con Fortaleza (2 dados).",
    },
    {
      id: "v20_vamp_elder",
      category: "Vástagos",
      label: "Vampiro antiguo",
      role: "antagonist",
      clan: "Tzimisce",
      sect: "Sabbat",
      generation: "7.ª",
      threat_level: "Extrema",
      concept: "Señor ancestral con reservas y poderes devastadores",
      health_max: 7, willpower_max: 9, blood_pool: 18, blood_pool_max: 20, humanity: 3,
      quick_pool: 10,
      disciplines: [{ name: "Vicisitud", level: 5 }, { name: "Animalismo", level: 4 }, { name: "Auspex", level: 4 }, { name: "Fortaleza", level: 3 }, { name: "Celeridad", level: 2 }],
      traits: {
        attributes: { Fuerza: 4, Destreza: 4, Resistencia: 5, Carisma: 4, Manipulación: 5, Apariencia: 3, Percepción: 4, Inteligencia: 5, Astucia: 5 },
        skills: { Pelea: 4, "Armas Cuerpo a Cuerpo": 4, Intimidación: 5, Ocultismo: 5, Medicina: 4, Política: 4, Etiqueta: 4 },
        virtues: { "Conciencia / Convicción": 4, "Autocontrol / Instinto": 5, Coraje: 5 },
      },
      motivations: "Imponer su voluntad feudal sobre todos los jóvenes.",
      notes: "Puede gastar hasta 3 puntos de sangre/turno y desatar Forma Horrenda.",
    },
    {
      id: "v20_sabbat",
      category: "Vástagos",
      label: "Cabeza de Pala del Sabbat",
      role: "antagonist",
      clan: "Brujah",
      sect: "Sabbat",
      generation: "11.ª",
      threat_level: "Alta",
      concept: "Asaltante fanático de manada",
      health_max: 7, willpower_max: 6, blood_pool: 11, blood_pool_max: 12, humanity: 4,
      quick_pool: 7,
      disciplines: [{ name: "Celeridad", level: 2 }, { name: "Potencia", level: 2 }],
      traits: {
        attributes: { Fuerza: 4, Destreza: 3, Resistencia: 4, Carisma: 2, Manipulación: 2, Apariencia: 2, Percepción: 3, Inteligencia: 2, Astucia: 3 },
        skills: { Pelea: 3, "Armas Cuerpo a Cuerpo": 3, Atletismo: 3, Intimidación: 3, Sigilo: 2 },
        virtues: { "Conciencia / Convicción": 3, "Autocontrol / Instinto": 2, Coraje: 4 },
      },
      motivations: "Desatar el caos en el dominio de la Camarilla.",
      notes: "Ataca en manada y no teme perder el control.",
    },
    {
      id: "v20_ancilla_social",
      category: "Vástagos",
      label: "Ancilla intrigante / Arpía",
      role: "npc",
      clan: "Toreador",
      sect: "Camarilla",
      generation: "10.ª",
      threat_level: "Media",
      concept: "Manipulador social que controla rumores y Elíseos",
      health_max: 7, willpower_max: 7, blood_pool: 12, blood_pool_max: 13, humanity: 6,
      quick_pool: 7,
      disciplines: [{ name: "Presencia", level: 3 }, { name: "Auspex", level: 3 }, { name: "Celeridad", level: 1 }],
      traits: {
        attributes: { Fuerza: 2, Destreza: 3, Resistencia: 2, Carisma: 4, Manipulación: 4, Apariencia: 4, Percepción: 4, Inteligencia: 3, Astucia: 4 },
        skills: { Etiqueta: 4, Empatía: 3, Subterfugio: 4, Política: 3, Interpretación: 3 },
        virtues: { "Conciencia / Convicción": 3, "Autocontrol / Instinto": 3, Coraje: 3 },
      },
      motivations: "Cobrar favores y dictar quién cae en desgracia.",
      notes: "Casi nunca combate sin escolta.",
    },
    // --- Sobrenaturales ---
    {
      id: "v20_werewolf_young",
      category: "Sobrenaturales",
      label: "Hombre lobo joven (Garou)",
      role: "antagonist",
      clan: "Desconocido",
      sect: "Independiente",
      generation: "Garou",
      threat_level: "Alta",
      concept: "Cachorro Garou recién unido a su manada",
      health_max: 7, willpower_max: 6, blood_pool: 0, blood_pool_max: 0, humanity: 6,
      quick_pool: 8,
      disciplines: [{ name: "Garras Crinos / Rabia", level: 3 }],
      traits: {
        attributes: { Fuerza: 5, Destreza: 4, Resistencia: 4, Carisma: 2, Manipulación: 2, Apariencia: 2, Percepción: 3, Inteligencia: 2, Astucia: 3 },
        skills: { Pelea: 4, Atletismo: 3, Supervivencia: 3, Alerta: 3, Sigilo: 2, Intimidación: 3 },
        virtues: { "Conciencia / Convicción": 3, "Autocontrol / Instinto": 2, Coraje: 5 },
      },
      motivations: "Proteger un túmulo o vengar a un hermano caído.",
      notes: "Regenera 1 nivel/turno (salvo plata o fuego), causa daño agravado. Ataca 2 veces con Rabia.",
    },
    {
      id: "v20_werewolf_veteran",
      category: "Sobrenaturales",
      label: "Hombre lobo veterano (Crinos)",
      role: "antagonist",
      clan: "Desconocido",
      sect: "Independiente",
      generation: "Garou",
      threat_level: "Extrema",
      concept: "Máquina de matar sobrenatural de 3 metros",
      health_max: 9, willpower_max: 8, blood_pool: 0, blood_pool_max: 0, humanity: 6,
      quick_pool: 11,
      disciplines: [{ name: "Garras Crinos / Dones / Rabia", level: 5 }],
      traits: {
        attributes: { Fuerza: 7, Destreza: 5, Resistencia: 6, Carisma: 2, Manipulación: 1, Apariencia: 0, Percepción: 4, Inteligencia: 3, Astucia: 4 },
        skills: { Pelea: 5, Atletismo: 4, Supervivencia: 4, Alerta: 4, Intimidación: 5, Sigilo: 2 },
        virtues: { "Conciencia / Convicción": 3, "Autocontrol / Instinto": 3, Coraje: 5 },
      },
      motivations: "Erradicar la corrupción del Wyrm (incluidos vampiros).",
      notes: "Regenera letal/contundente cada turno. Daño agravado Fue+2. Vulnerable a la plata.",
    },
    {
      id: "v20_wraith",
      category: "Sobrenaturales",
      label: "Espectro / Wraith",
      role: "antagonist",
      clan: "Desconocido",
      sect: "Independiente",
      generation: "Espectro",
      threat_level: "Media",
      concept: "Alma atormentada capaz de alterar objetos físicos",
      health_max: 7, willpower_max: 7, blood_pool: 0, blood_pool_max: 0, humanity: 5,
      quick_pool: 6,
      disciplines: [{ name: "Arcanoi (Poltergeist / Terror)", level: 3 }],
      traits: {
        attributes: { Fuerza: 2, Destreza: 3, Resistencia: 3, Carisma: 2, Manipulación: 3, Apariencia: 2, Percepción: 3, Inteligencia: 2, Astucia: 3 },
        skills: { Intimidación: 4, Sigilo: 4, Alerta: 3, Ocultismo: 3, Pelea: 2 },
        virtues: { "Conciencia / Convicción": 2, "Autocontrol / Instinto": 2, Coraje: 4 },
      },
      motivations: "Cumplir su pasión pendiente o destruir a los intrusos.",
      notes: "Solo herido por poderes espirituales, Nigromancia, hierro/fuego o romper su grillete.",
    },
    {
      id: "v20_mage",
      category: "Sobrenaturales",
      label: "Mago iniciado",
      role: "antagonist",
      clan: "Desconocido",
      sect: "Independiente",
      generation: "Mago",
      threat_level: "Alta",
      concept: "Hechicero mortal capaz de doblar la realidad con cautela",
      health_max: 7, willpower_max: 7, blood_pool: 10, blood_pool_max: 10, humanity: 7,
      quick_pool: 6,
      disciplines: [{ name: "Arete / Esferas", level: 3 }],
      traits: {
        attributes: { Fuerza: 2, Destreza: 2, Resistencia: 3, Carisma: 3, Manipulación: 3, Apariencia: 2, Percepción: 3, Inteligencia: 4, Astucia: 3 },
        skills: { Ocultismo: 4, Ciencia: 3, Academicismo: 3, Alerta: 3, Investigación: 3, "Armas de Fuego": 1 },
        virtues: { "Conciencia / Convicción": 3, "Autocontrol / Instinto": 3, Coraje: 3 },
      },
      motivations: "Investigar anomalías o recolectar sangre vampírica para sus estudios.",
      notes: "Frágil físicamente, pero muy peligroso si prepara rituales.",
    },
  ],

  VDA20: [
    // --- Mortales y Fuerzas ---
    {
      id: "vda_guard",
      category: "Mortales y Fuerzas",
      label: "Guardia de ciudad / Soldado",
      role: "antagonist",
      clan: "Mortal / Inquisición",
      sect: "Feudo Local",
      generation: "Mortal",
      threat_level: "Baja",
      concept: "Hombre de armas con lanza, escudo y antorcha",
      health_max: 7, willpower_max: 5, blood_pool: 10, blood_pool_max: 10, humanity: 7,
      quick_pool: 5,
      disciplines: [],
      traits: {
        road_name: "Camino del Cielo",
        attributes: { Fuerza: 3, Destreza: 3, Resistencia: 3, Carisma: 2, Manipulación: 2, Apariencia: 2, Percepción: 2, Inteligencia: 2, Astucia: 2 },
        skills: { "Armas Cuerpo a Cuerpo": 3, Arquería: 2, Pelea: 2, Alerta: 2, Montar: 1 },
        virtues: { "Conciencia / Convicción": 3, "Autocontrol / Instinto": 3, Coraje: 3 },
      },
      motivations: "Vigilar las murallas y evitar la ira de su señor.",
      notes: "Equipo: cota de malla ligera (+2 absorción), lanza (Fue+2 letal), antorcha (fuego).",
    },
    {
      id: "vda_knight",
      category: "Mortales y Fuerzas",
      label: "Caballero / Guardia de élite",
      role: "antagonist",
      clan: "Mortal / Inquisición",
      sect: "Feudo Local",
      generation: "Mortal",
      threat_level: "Media",
      concept: "Guerrero veterano con armadura pesada y caballo de guerra",
      health_max: 7, willpower_max: 6, blood_pool: 10, blood_pool_max: 10, humanity: 7,
      quick_pool: 7,
      disciplines: [],
      traits: {
        road_name: "Camino de los Reyes",
        attributes: { Fuerza: 4, Destreza: 3, Resistencia: 4, Carisma: 3, Manipulación: 2, Apariencia: 2, Percepción: 2, Inteligencia: 2, Astucia: 3 },
        skills: { "Armas Cuerpo a Cuerpo": 4, Montar: 4, Pelea: 3, Liderazgo: 2, Intimidación: 3, Etiqueta: 2 },
        virtues: { "Conciencia / Convicción": 3, "Autocontrol / Instinto": 3, Coraje: 4 },
      },
      motivations: "Defender el honor del señor feudal y la fe.",
      notes: "Equipo: armadura pesada (+4 absorción), espada larga (Fue+2 letal), escudo.",
    },
    {
      id: "vda_bandit",
      category: "Mortales y Fuerzas",
      label: "Bandido de caminos",
      role: "antagonist",
      clan: "Mortal / Inquisición",
      sect: "Independiente",
      generation: "Mortal",
      threat_level: "Baja",
      concept: "Salteador curtido en bosques y posadas",
      health_max: 7, willpower_max: 4, blood_pool: 10, blood_pool_max: 10, humanity: 5,
      quick_pool: 5,
      disciplines: [],
      traits: {
        road_name: "Camino de la Humanidad",
        attributes: { Fuerza: 3, Destreza: 3, Resistencia: 3, Carisma: 2, Manipulación: 2, Apariencia: 2, Percepción: 3, Inteligencia: 2, Astucia: 3 },
        skills: { "Armas Cuerpo a Cuerpo": 2, Arquería: 2, Sigilo: 3, Supervivencia: 3, Latrocinio: 2, Montar: 2 },
        virtues: { "Conciencia / Convicción": 2, "Autocontrol / Instinto": 2, Coraje: 3 },
      },
      motivations: "Cobrar peaje o saquear carromatos solitarios.",
      notes: "Suelen emboscar en grupos de 3–5 con arcos cortos y dagas.",
    },
    {
      id: "vda_inquisitor",
      category: "Mortales y Fuerzas",
      label: "Inquisidor / Monje cazador",
      role: "antagonist",
      clan: "Mortal / Inquisición",
      sect: "Inquisición / Iglesia",
      generation: "Mortal",
      threat_level: "Alta",
      concept: "Cazador devoto armado con cruz, fuego y Fe Verdadera",
      health_max: 7, willpower_max: 8, blood_pool: 10, blood_pool_max: 10, humanity: 8,
      quick_pool: 7,
      disciplines: [{ name: "Fe Verdadera", level: 2 }],
      traits: {
        road_name: "Camino del Cielo",
        attributes: { Fuerza: 3, Destreza: 3, Resistencia: 3, Carisma: 3, Manipulación: 3, Apariencia: 2, Percepción: 4, Inteligencia: 3, Astucia: 3 },
        skills: { Teología: 4, Investigación: 3, "Armas Cuerpo a Cuerpo": 2, Intimidación: 3, Ocultismo: 3, Alerta: 3 },
        virtues: { "Conciencia / Convicción": 4, "Autocontrol / Instinto": 4, Coraje: 5 },
      },
      motivations: "Erradicar a los demonios de la noche de su diócesis.",
      notes: "Fe Verdadera protege contra poderes mentales y repele cainitas.",
    },
    // --- Vástagos ---
    {
      id: "vda_ghoul",
      category: "Vástagos",
      label: "Ghoul escudero / Criado",
      role: "antagonist",
      clan: "Ghoul",
      sect: "Feudo Local",
      generation: "Ghoul",
      threat_level: "Media",
      concept: "Siervo de sangre devoto armado para proteger la cripta",
      health_max: 7, willpower_max: 5, blood_pool: 2, blood_pool_max: 10, humanity: 6,
      quick_pool: 6,
      disciplines: [{ name: "Potencia", level: 1 }, { name: "Fortaleza", level: 1 }],
      traits: {
        road_name: "Camino de la Humanidad",
        attributes: { Fuerza: 3, Destreza: 3, Resistencia: 3, Carisma: 2, Manipulación: 2, Apariencia: 2, Percepción: 3, Inteligencia: 2, Astucia: 2 },
        skills: { "Armas Cuerpo a Cuerpo": 3, Pelea: 2, Montar: 2, Alerta: 2, Sigilo: 2 },
        virtues: { "Conciencia / Convicción": 2, "Autocontrol / Instinto": 3, Coraje: 4 },
      },
      motivations: "Custodiar el refugio diurno de su amo.",
      notes: "1 éxito automático en Fuerza por Potencia.",
    },
    {
      id: "vda_vamp_young",
      category: "Vástagos",
      label: "Vampiro joven (Neonato medieval)",
      role: "antagonist",
      clan: "Brujah",
      sect: "Bajos Clanes",
      generation: "11.ª",
      threat_level: "Media",
      concept: "Chiquillo audaz buscando favor en la Guerra de los Príncipes",
      health_max: 7, willpower_max: 6, blood_pool: 11, blood_pool_max: 12, humanity: 6,
      quick_pool: 6,
      disciplines: [{ name: "Potencia", level: 2 }, { name: "Celeridad", level: 1 }, { name: "Presencia", level: 1 }],
      traits: {
        road_name: "Camino de la Humanidad",
        attributes: { Fuerza: 3, Destreza: 3, Resistencia: 3, Carisma: 3, Manipulación: 2, Apariencia: 2, Percepción: 3, Inteligencia: 2, Astucia: 3 },
        skills: { "Armas Cuerpo a Cuerpo": 3, Pelea: 3, Montar: 2, Atletismo: 2, Intimidación: 2, Etiqueta: 1 },
        virtues: { "Conciencia / Convicción": 3, "Autocontrol / Instinto": 3, Coraje: 3 },
      },
      motivations: "Servir a su Sire y reclamar su primer dominio.",
      notes: "Lleva espada bastarda o maza. Puede gastar 1 Sangre para 1 acción extra.",
    },
    {
      id: "vda_vamp_ancilla",
      category: "Vástagos",
      label: "Vampiro veterano (Ancilla feudal)",
      role: "antagonist",
      clan: "Lasombra",
      sect: "Altos Clanes",
      generation: "9.ª",
      threat_level: "Alta",
      concept: "Barón sombrío que gobierna con miedo y acero",
      health_max: 7, willpower_max: 8, blood_pool: 13, blood_pool_max: 14, humanity: 5,
      quick_pool: 8,
      disciplines: [{ name: "Obtenebración", level: 3 }, { name: "Dominación", level: 3 }, { name: "Potencia", level: 2 }],
      traits: {
        road_name: "Camino de la Noche",
        attributes: { Fuerza: 3, Destreza: 3, Resistencia: 4, Carisma: 4, Manipulación: 4, Apariencia: 3, Percepción: 3, Inteligencia: 3, Astucia: 4 },
        skills: { "Armas Cuerpo a Cuerpo": 3, Etiqueta: 4, Montar: 3, Política: 4, Ocultismo: 3, Intimidación: 3, Senescal: 3 },
        virtues: { "Conciencia / Convicción": 3, "Autocontrol / Instinto": 4, Coraje: 4 },
      },
      motivations: "Expandir su feudo nocturnal y humillar a sus rivales.",
      notes: "Combina Sudario de Noche y Brazos del Abismo para controlar la sala.",
    },
    {
      id: "vda_vamp_elder",
      category: "Vástagos",
      label: "Vampiro antiguo (Señor de la Noche)",
      role: "antagonist",
      clan: "Tzimisce",
      sect: "Altos Clanes",
      generation: "6.ª",
      threat_level: "Extrema",
      concept: "Voivoda milenario señor de castillos, tierras y pesadillas",
      health_max: 7, willpower_max: 9, blood_pool: 24, blood_pool_max: 30, humanity: 4,
      quick_pool: 10,
      disciplines: [{ name: "Vicisitud", level: 5 }, { name: "Koldunismo", level: 4 }, { name: "Animalismo", level: 4 }, { name: "Fortaleza", level: 3 }, { name: "Auspex", level: 3 }],
      traits: {
        road_name: "Camino de la Metamorfosis",
        attributes: { Fuerza: 4, Destreza: 4, Resistencia: 5, Carisma: 4, Manipulación: 5, Apariencia: 3, Percepción: 4, Inteligencia: 5, Astucia: 5 },
        skills: { "Armas Cuerpo a Cuerpo": 4, Pelea: 4, Intimidación: 5, Ocultismo: 5, Teología: 4, Medicina: 4, Política: 5, Senescal: 4 },
        virtues: { "Conciencia / Convicción": 4, "Autocontrol / Instinto": 5, Coraje: 5 },
      },
      motivations: "Asegurar que su dominio jamás caiga ante la Iglesia ni otros antiguos.",
      notes: "En su tierra es casi imbatible; rodeado de szlachta y espíritus koldúnicos.",
    },
    {
      id: "vda_cappadocian",
      category: "Vástagos",
      label: "Erudito Capadocio",
      role: "npc",
      clan: "Capadocio",
      sect: "Altos Clanes",
      generation: "10.ª",
      threat_level: "Media",
      concept: "Monje sepulcral estudioso de la muerte y la anatomía",
      health_max: 7, willpower_max: 7, blood_pool: 12, blood_pool_max: 13, humanity: 6,
      quick_pool: 6,
      disciplines: [{ name: "Mortis", level: 3 }, { name: "Auspex", level: 2 }, { name: "Fortaleza", level: 1 }],
      traits: {
        road_name: "Camino de los Huesos",
        attributes: { Fuerza: 2, Destreza: 2, Resistencia: 3, Carisma: 2, Manipulación: 2, Apariencia: 1, Percepción: 4, Inteligencia: 4, Astucia: 3 },
        skills: { Academicismo: 3, Medicina: 3, Ocultismo: 3, Teología: 4, Investigación: 3, "Sabiduría Popular": 2 },
        virtues: { "Conciencia / Convicción": 4, "Autocontrol / Instinto": 4, Coraje: 3 },
      },
      motivations: "Comprender el umbral entre la vida y el descanso eterno.",
      notes: "Conoce rituales de Mortis y sabe conservar o interrogar cadáveres.",
    },
    {
      id: "vda_assamite",
      category: "Vástagos",
      label: "Asesino Assamita",
      role: "antagonist",
      clan: "Assamita",
      sect: "Bajos Clanes",
      generation: "9.ª",
      threat_level: "Alta",
      concept: "Sombra silenciosa enviada por contrato o venganza",
      health_max: 7, willpower_max: 7, blood_pool: 13, blood_pool_max: 14, humanity: 6,
      quick_pool: 8,
      disciplines: [{ name: "Extinción", level: 3 }, { name: "Celeridad", level: 3 }, { name: "Ofuscación", level: 2 }],
      traits: {
        road_name: "Camino de la Sangre",
        attributes: { Fuerza: 3, Destreza: 4, Resistencia: 3, Carisma: 2, Manipulación: 3, Apariencia: 2, Percepción: 4, Inteligencia: 3, Astucia: 4 },
        skills: { "Armas Cuerpo a Cuerpo": 4, Arquería: 3, Sigilo: 4, Atletismo: 3, Alerta: 4, Supervivencia: 3 },
        virtues: { "Conciencia / Convicción": 4, "Autocontrol / Instinto": 4, Coraje: 4 },
      },
      motivations: "Cumplir su contrato y juzgar la sangre de los indignos.",
      notes: "Usa Silencio de la Muerte antes de atacar con cimitarra o veneno.",
    },
    // --- Sobrenaturales ---
    {
      id: "vda_lupine_young",
      category: "Sobrenaturales",
      label: "Hombre lobo joven (Lupino)",
      role: "antagonist",
      clan: "Desconocido",
      sect: "Independiente",
      generation: "Lupino",
      threat_level: "Alta",
      concept: "Bestia salvaje del bosque que acecha caminos nocturnos",
      health_max: 7, willpower_max: 6, blood_pool: 0, blood_pool_max: 0, humanity: 6,
      quick_pool: 8,
      disciplines: [{ name: "Garras de Lupino / Rabia", level: 3 }],
      traits: {
        road_name: "Camino de la Bestia",
        attributes: { Fuerza: 5, Destreza: 4, Resistencia: 4, Carisma: 2, Manipulación: 1, Apariencia: 1, Percepción: 4, Inteligencia: 2, Astucia: 3 },
        skills: { Pelea: 4, Atletismo: 3, Supervivencia: 4, Alerta: 3, Sigilo: 3, Intimidación: 3 },
        virtues: { "Conciencia / Convicción": 3, "Autocontrol / Instinto": 2, Coraje: 5 },
      },
      motivations: "Impedir que las sanguijuelas crucen los lindes del bosque sagrado.",
      notes: "Regenera 1 daño/turno (salvo plata o fuego). Sus garras causan daño agravado.",
    },
    {
      id: "vda_lupine_elder",
      category: "Sobrenaturales",
      label: "Hombre lobo veterano (Lupino Crinos)",
      role: "antagonist",
      clan: "Desconocido",
      sect: "Independiente",
      generation: "Lupino",
      threat_level: "Extrema",
      concept: "Terror de los bosques europeos en forma de guerra",
      health_max: 9, willpower_max: 8, blood_pool: 0, blood_pool_max: 0, humanity: 6,
      quick_pool: 11,
      disciplines: [{ name: "Garras Crinos / Dones / Rabia", level: 5 }],
      traits: {
        road_name: "Camino de la Bestia",
        attributes: { Fuerza: 7, Destreza: 5, Resistencia: 6, Carisma: 2, Manipulación: 1, Apariencia: 0, Percepción: 4, Inteligencia: 3, Astucia: 4 },
        skills: { Pelea: 5, Atletismo: 4, Supervivencia: 5, Alerta: 4, Intimidación: 5, Sigilo: 2 },
        virtues: { "Conciencia / Convicción": 3, "Autocontrol / Instinto": 3, Coraje: 5 },
      },
      motivations: "Destruir castillos y pueblos malditos por los cainitas.",
      notes: "Regenera 1–2 niveles/turno; daño agravado Fue+2. Solo la plata frena su furia.",
    },
    {
      id: "vda_gargoyle",
      category: "Sobrenaturales",
      label: "Gárgola centinela",
      role: "antagonist",
      clan: "Gárgola",
      sect: "Feudo Local",
      generation: "10.ª",
      threat_level: "Alta",
      concept: "Guardián de piedra alado creado por los Tremere",
      health_max: 9, willpower_max: 6, blood_pool: 11, blood_pool_max: 13, humanity: 4,
      quick_pool: 7,
      disciplines: [{ name: "Fortaleza", level: 3 }, { name: "Potencia", level: 2 }, { name: "Visceratika", level: 2 }],
      traits: {
        road_name: "Camino de la Humanidad",
        attributes: { Fuerza: 5, Destreza: 2, Resistencia: 5, Carisma: 1, Manipulación: 1, Apariencia: 0, Percepción: 3, Inteligencia: 2, Astucia: 3 },
        skills: { Pelea: 3, Atletismo: 3, Alerta: 4, Intimidación: 4, Sigilo: 2 },
        virtues: { "Conciencia / Convicción": 2, "Autocontrol / Instinto": 2, Coraje: 5 },
      },
      motivations: "Obedecer ciegamente las órdenes de su amo Tremere.",
      notes: "Piel pétrea (+absorción), vuela y se confunde con estatuas.",
    },
    {
      id: "vda_wraith",
      category: "Sobrenaturales",
      label: "Espectro de cripta",
      role: "antagonist",
      clan: "Desconocido",
      sect: "Independiente",
      generation: "Espectro",
      threat_level: "Media",
      concept: "Difunto furioso que ronda osarios y abadías",
      health_max: 7, willpower_max: 7, blood_pool: 0, blood_pool_max: 0, humanity: 5,
      quick_pool: 6,
      disciplines: [{ name: "Terror / Poltergeist", level: 3 }],
      traits: {
        road_name: "Camino de los Huesos",
        attributes: { Fuerza: 2, Destreza: 3, Resistencia: 3, Carisma: 2, Manipulación: 3, Apariencia: 1, Percepción: 3, Inteligencia: 2, Astucia: 3 },
        skills: { Intimidación: 4, Sigilo: 4, Alerta: 3, Ocultismo: 3, Pelea: 2 },
        virtues: { "Conciencia / Convicción": 2, "Autocontrol / Instinto": 2, Coraje: 4 },
      },
      motivations: "Proteger su sepultura o atormentar a sus asesinos.",
      notes: "Inmune a espadas comunes; vulnerable a Mortis, Fe Verdadera o destruir su reliquia.",
    },
  ],
};

// ---------------------------------------------------------------------------
// Ampliación de Bestiario: Animales y Masillas adicionales (V5 / V20 / VDA20)
// ---------------------------------------------------------------------------

function _buildExtraAnimalsAndFoes(edition) {
  const isV5 = edition === "V5";
  const isDA = edition === "VDA20";
  const baseVitals = isV5
    ? { hunger: 0, blood_potency: 0 }
    : { blood_pool: 0, blood_pool_max: 0 };

  const animals = [
    {
      id: `${edition}_dog`, category: "Animales y Bestias", label: "Perro guardián / Mastín",
      role: "antagonist", clan: "Animal", sect: isDA ? "Feudo Local" : "Mortal", generation: "Bestia",
      threat_level: "Baja", concept: "Canino territorial entrenado para morder y alertar",
      health_max: 4, willpower_max: 3, humanity: 0, quick_pool: 4, general_difficulty: 2, ...baseVitals,
      disciplines: [], traits: { attributes: { Fuerza: 3, Destreza: 3, Resistencia: 2, Astucia: 3 }, skills: { Pelea: 2, Atletismo: 3 } },
      motivations: "Proteger su territorio y ladrar ante intrusos.",
      notes: "Rastrea por olfato (+2). Mordisco +1 daño.",
    },
    {
      id: `${edition}_ghoul_hound`, category: "Animales y Bestias", label: "Sabueso Ghoul (Perro infernal)",
      role: "antagonist", clan: "Ghoul", sect: isDA ? "Altos Clanes" : "Camarilla", generation: "Ghoul",
      threat_level: "Media", concept: "Perro monstruoso alimentado con sangre vampírica",
      health_max: 6, willpower_max: 5, humanity: 0, quick_pool: 6, general_difficulty: 3, ...baseVitals,
      disciplines: [{ name: "Potencia", level: 1 }, { name: "Fortaleza", level: 1 }],
      traits: { attributes: { Fuerza: 4, Destreza: 3, Resistencia: 4, Astucia: 3 }, skills: { Pelea: 3, Atletismo: 3 } },
      motivations: "Obedecer a su domitor y despedazar presas.",
      notes: "Feroz y leal; absorbe daño y muerde causando daño letal/agravado a mortales.",
    },
    {
      id: `${edition}_wolf`, category: "Animales y Bestias", label: "Lobo salvaje",
      role: "antagonist", clan: "Animal", sect: "Independiente", generation: "Bestia",
      threat_level: "Baja", concept: "Depredador de manada ágil y astuto",
      health_max: 5, willpower_max: 4, humanity: 0, quick_pool: 5, general_difficulty: 2, ...baseVitals,
      disciplines: [], traits: { attributes: { Fuerza: 3, Destreza: 3, Resistencia: 3, Astucia: 3 }, skills: { Pelea: 3, Atletismo: 3, Sigilo: 2 } },
      motivations: "Cazar en grupo y evitar el fuego.",
      notes: "Con ventaja de manada (+1–2 dados). Vulnerable a miedo/fuego.",
    },
    {
      id: `${edition}_rats`, category: "Animales y Bestias", label: "Enjambre de ratas",
      role: "antagonist", clan: "Animal", sect: "Independiente", generation: "Bestia",
      threat_level: "Media", concept: "Decenas de roedores moviéndose como una sola marea",
      health_max: 6, willpower_max: 3, humanity: 0, quick_pool: 5, general_difficulty: 2, ...baseVitals,
      disciplines: [{ name: "Enjambre / Plaga", level: 2 }],
      traits: { attributes: { Fuerza: 2, Destreza: 3, Resistencia: 3, Astucia: 2 }, skills: { Pelea: 3, Sigilo: 3 } },
      motivations: "Roer, espiar o abrumar por número bajo orden de Animalismo.",
      notes: "Recibe daño reducido de armas punzantes; vulnerable a fuego y área.",
    },
    {
      id: `${edition}_raven`, category: "Animales y Bestias", label: isDA ? "Cuervo / Halcón espía" : "Cuervo mensajero / Espía",
      role: "npc", clan: "Animal", sect: "Independiente", generation: "Bestia",
      threat_level: "Baja", concept: "Ave silenciosa ideal para vigilancia y mensajes",
      health_max: 2, willpower_max: 3, humanity: 0, quick_pool: 3, general_difficulty: 2, ...baseVitals,
      disciplines: [{ name: "Vuelo", level: 2 }],
      traits: { attributes: { Fuerza: 1, Destreza: 4, Resistencia: 1, Astucia: 3 }, skills: { Alerta: 3, Consciencia: 3 } },
      motivations: "Observar desde los tejados y volver junto a su amo.",
      notes: "Muy difícil de golpear en vuelo (−2 dados).",
    },
    {
      id: `${edition}_bats`, category: "Animales y Bestias", label: "Enjambre de murciélagos",
      role: "antagonist", clan: "Animal", sect: "Independiente", generation: "Bestia",
      threat_level: "Baja", concept: "Nube chirriante que ciega, confunde y aterroriza",
      health_max: 4, willpower_max: 3, humanity: 0, quick_pool: 4, general_difficulty: 2, ...baseVitals,
      disciplines: [{ name: "Ecolocalización / Vuelo", level: 2 }],
      traits: { attributes: { Fuerza: 1, Destreza: 4, Resistencia: 2, Astucia: 2 }, skills: { Atletismo: 3, Sigilo: 2 } },
      motivations: "Desorientar intrusos en criptas, cuevas o callejones.",
      notes: "Impone −2 a la percepción visual y tiradas de concentración dentro del enjambre.",
    },
    {
      id: `${edition}_bear`, category: "Animales y Bestias", label: "Oso pardo / Bestia mayor",
      role: "antagonist", clan: "Animal", sect: "Independiente", generation: "Bestia",
      threat_level: "Alta", concept: "Fuerza bruta salvaje capaz de partir huesos y puertas",
      health_max: 9, willpower_max: 4, humanity: 0, quick_pool: 7, general_difficulty: 4, ...baseVitals,
      disciplines: [], traits: { attributes: { Fuerza: 5, Destreza: 2, Resistencia: 5, Astucia: 2 }, skills: { Pelea: 3, Intimidación: 4 } },
      motivations: "Defender sus crías o atacar a quien se interponga.",
      notes: "Zarpazo letal (+3). Muy resistente al daño contundente.",
    },
    {
      id: `${edition}_horse`, category: "Animales y Bestias", label: isDA ? "Caballo de guerra / Corcel" : "Caballo / Montura",
      role: "npc", clan: "Animal", sect: isDA ? "Feudo Local" : "Mortal", generation: "Bestia",
      threat_level: "Baja", concept: "Montura entrenada para galope, carga y ruido",
      health_max: 8, willpower_max: 4, humanity: 0, quick_pool: 5, general_difficulty: 2, ...baseVitals,
      disciplines: [], traits: { attributes: { Fuerza: 5, Destreza: 3, Resistencia: 4, Astucia: 2 }, skills: { Atletismo: 4, Pelea: 2 } },
      motivations: "Huir del olor de los depredadores sobrenaturales (salvo entrenado).",
      notes: "Los vampiros sin Trato con Animales sufren +2 Dif. al montar.",
    },
    {
      id: `${edition}_snake`, category: "Animales y Bestias", label: "Serpiente venenosa",
      role: "antagonist", clan: "Animal", sect: "Independiente", generation: "Bestia",
      threat_level: "Media", concept: "Víbora silenciosa con colmillos tóxicos",
      health_max: 2, willpower_max: 2, humanity: 0, quick_pool: 4, general_difficulty: 3, ...baseVitals,
      disciplines: [{ name: "Veneno", level: 2 }],
      traits: { attributes: { Fuerza: 1, Destreza: 4, Resistencia: 1, Astucia: 2 }, skills: { Sigilo: 4, Pelea: 2 } },
      motivations: "Morder si es perturbada o invocada con Serpentis/Animalismo.",
      notes: "Veneno letal para mortales; causa náuseas/penalizador a vampiros si no se purga.",
    },
  ];

  const extraFoes = [
    {
      id: `${edition}_sniper`, category: "Mortales y Fuerzas", label: isDA ? "Arquero / Ballestero de muralla" : "Francotirador / Tirador",
      role: "antagonist", clan: isDA ? "Mortal / Inquisición" : "Mortal / SI", sect: isDA ? "Feudo Local" : "Segunda Inquisición", generation: "Mortal",
      threat_level: "Media", concept: isDA ? "Tirador apostado con ballesta pesada y virotes de fresno" : "Tirador emboscado en azotea con mira térmica",
      health_max: isV5 ? 5 : 7, willpower_max: 5, humanity: 7, quick_pool: 6, general_difficulty: 3, ...baseVitals,
      disciplines: [], traits: { attributes: { Destreza: 4, Astucia: 3, Resistencia: 2 }, skills: isDA ? { Arquería: 4, Sigilo: 3 } : { "Armas de Fuego": 4, Sigilo: 3 } },
      motivations: "Mantener distancia y abatir al objetivo antes de que llegue.",
      notes: isDA ? "Ballesta causa daño letal; 1 turno para recargar." : "Rifle de largo alcance (+3 daño); evita combate cercano.",
    },
    {
      id: `${edition}_mercenary`, category: "Mortales y Fuerzas", label: isDA ? "Mercenario / Soldado veterano" : "Sicario / Mercenario profesional",
      role: "antagonist", clan: isDA ? "Mortal / Inquisición" : "Mortal / SI", sect: "Independiente", generation: "Mortal",
      threat_level: "Media", concept: "Combatiente pagado sin escrúpulos y con experiencia real",
      health_max: isV5 ? 6 : 7, willpower_max: 6, humanity: 5, quick_pool: 6, general_difficulty: 3, ...baseVitals,
      disciplines: [], traits: { attributes: { Fuerza: 3, Destreza: 3, Resistencia: 3, Astucia: 3 }, skills: isDA ? { "Armas Cuerpo a Cuerpo": 4, Pelea: 3 } : { "Armas de Fuego": 3, Pelea: 3, Sigilo: 2 } },
      motivations: "Cumplir el contrato y cobrar en oro/efectivo.",
      notes: "Se retira si el enemigo resulta claramente sobrenatural.",
    },
    {
      id: `${edition}_szlachta`, category: "Vástagos", label: "Szlachta (Guardia deformado Tzimisce)",
      role: "antagonist", clan: "Tzimisce", sect: isDA ? "Altos Clanes" : "Sabbat", generation: "Ghoul",
      threat_level: "Alta", concept: "Ghoul esculpido con placas óseas y garras de hueso",
      health_max: 8, willpower_max: 5, humanity: 1, quick_pool: 7, general_difficulty: 4, ...baseVitals,
      disciplines: [{ name: "Potencia", level: 2 }, { name: "Armadura Ósea", level: 2 }],
      traits: { attributes: { Fuerza: 4, Destreza: 3, Resistencia: 4 }, skills: { Pelea: 3, "Armas Cuerpo a Cuerpo": 3, Intimidación: 4 } },
      motivations: "Morir protegiendo el castillo o refugio de su señor Tzimisce.",
      notes: "Armadura de hueso (+3 protección) y armas óseas letales.",
    },
    {
      id: `${edition}_nosferatu_info`, category: "Vástagos", label: "Nosferatu informante",
      role: "npc", clan: "Nosferatu", sect: isDA ? "Bajos Clanes" : "Camarilla", generation: "11.ª",
      threat_level: "Baja", concept: "Rata de alcantarilla que vende secretos por sangre o favores",
      health_max: isV5 ? 6 : 7, willpower_max: 6, humanity: 6, quick_pool: 6, general_difficulty: 3,
      ...(isV5 ? { hunger: 2, blood_potency: 1 } : { blood_pool: 10, blood_pool_max: 12 }),
      disciplines: [{ name: "Ofuscación", level: 3 }, { name: "Animalismo", level: 2 }],
      traits: { attributes: { Astucia: 4, Inteligencia: 3, Destreza: 3 }, skills: { Sigilo: 4, Investigación: 3 } },
      motivations: "Sobrevivir vendiendo información al mejor postor.",
      notes: "Nunca negocia sin una ruta de escape invisible.",
    },
    {
      id: `${edition}_demon`, category: "Sobrenaturales", label: "Demonio menor / Poseído",
      role: "antagonist", clan: "Baali", sect: "Independiente", generation: "Infernal",
      threat_level: "Extrema", concept: "Entidad corrupta o mortal poseído que exhala ceniza y fuego",
      health_max: 9, willpower_max: 8, humanity: 0, quick_pool: 8, general_difficulty: 5, ...baseVitals,
      disciplines: [{ name: "Fuego Infernal / Posesión", level: 4 }],
      traits: { attributes: { Fuerza: 4, Resistencia: 4, Manipulación: 4, Astucia: 3 }, skills: { Pelea: 4, Intimidación: 5, Ocultismo: 4 } },
      motivations: "Corromper almas, provocar pactos y sembrar matanza.",
      notes: "Daño agravado con fuego oscuro; muy vulnerable a Fe Verdadera y exorcismos.",
    },
  ];

  return [...extraFoes, ...animals];
}

NPC_TEMPLATES.V5.push(..._buildExtraAnimalsAndFoes("V5"));
NPC_TEMPLATES.V20.push(..._buildExtraAnimalsAndFoes("V20"));
NPC_TEMPLATES.VDA20.push(..._buildExtraAnimalsAndFoes("VDA20"));

export const GROUP_PRESETS = {
  V5: [
    {
      id: "grp_v5_si_squad",
      label: "Escuadra de la Segunda Inquisición",
      tag: "segunda-inquisicion",
      rel_type: "Aliado",
      rel_label: "Mismo pelotón táctico",
      description: "Unidad operativa con oficial, dos asaltantes y apoyo de vigilancia.",
      members: [
        { role: "antagonist", title: "Comandante táctico", clan: "Mortal / SI", sect: "Segunda Inquisición", threat_level: "Alta", health_max: 7, willpower_max: 7, quick_pool: 7, concept: "Oficial de campo con armadura ligera y munición incendiaria" },
        { role: "antagonist", title: "Tirador / Francotirador", clan: "Mortal / SI", sect: "Segunda Inquisición", threat_level: "Media", health_max: 6, willpower_max: 6, quick_pool: 6, concept: "Especialista en sensores térmicos y rifle de precisión" },
        { role: "antagonist", title: "Asaltante", clan: "Mortal / SI", sect: "Segunda Inquisición", threat_level: "Media", health_max: 6, willpower_max: 5, quick_pool: 6, concept: "Agente de choque armado con escopeta y granadas cegadoras" },
        { role: "antagonist", title: "Asaltante", clan: "Mortal / SI", sect: "Segunda Inquisición", threat_level: "Media", health_max: 6, willpower_max: 5, quick_pool: 6, concept: "Agente de choque armado con subfusil y estacas" },
      ],
    },
    {
      id: "grp_v5_anarch_coterie",
      label: "Coterie Anarquista rival",
      tag: "anarquistas",
      rel_type: "Coterie",
      rel_label: "Coterie rival",
      description: "Tres Vástagos jóvenes que disputan el territorio callejero.",
      members: [
        { role: "npc", title: "Líder Brujah", clan: "Brujah", sect: "Anarquista", generation: "12.ª", threat_level: "Media", health_max: 7, willpower_max: 6, hunger: 2, blood_potency: 1, quick_pool: 7, disciplines: [{ name: "Potencia", level: 2 }, { name: "Celeridad", level: 2 }], concept: "Agitador carismático del barrio" },
        { role: "npc", title: "Explorador Gangrel", clan: "Gangrel", sect: "Anarquista", generation: "12.ª", threat_level: "Media", health_max: 7, willpower_max: 5, hunger: 2, blood_potency: 1, quick_pool: 6, disciplines: [{ name: "Protean", level: 2 }, { name: "Fortaleza", level: 1 }], concept: "Rastreador urbano que vigila el perímetro" },
        { role: "npc", title: "Espía Nosferatu", clan: "Nosferatu", sect: "Anarquista", generation: "13.ª", threat_level: "Baja", health_max: 6, willpower_max: 6, hunger: 1, blood_potency: 1, quick_pool: 6, disciplines: [{ name: "Ofuscación", level: 2 }, { name: "Animalismo", level: 1 }], concept: "Informante y técnico de cámaras callejeras" },
      ],
    },
    {
      id: "grp_v5_elysium_court",
      label: "Séquito del Elíseo (Camarilla)",
      tag: "eliseo",
      rel_type: "Aliado",
      rel_label: "Corte del Elíseo",
      description: "Acompañamiento social de un Príncipe o Senescal.",
      members: [
        { role: "npc", title: "Arpía", clan: "Toreador", sect: "Camarilla", generation: "10.ª", threat_level: "Media", health_max: 6, willpower_max: 7, hunger: 1, blood_potency: 2, quick_pool: 7, disciplines: [{ name: "Presencia", level: 3 }, { name: "Auspex", level: 2 }], concept: "Cronista implacable de favores y humillaciones" },
        { role: "npc", title: "Sabueso", clan: "Ventrue", sect: "Camarilla", generation: "10.ª", threat_level: "Alta", health_max: 7, willpower_max: 6, hunger: 1, blood_potency: 2, quick_pool: 8, disciplines: [{ name: "Dominación", level: 2 }, { name: "Fortaleza", level: 3 }], concept: "Guardaespaldas silencioso del Príncipe" },
        { role: "npc", title: "Ghoul Mayordomo", clan: "Ghoul", sect: "Camarilla", generation: "Ghoul", threat_level: "Baja", health_max: 5, willpower_max: 5, hunger: 0, blood_potency: 0, quick_pool: 5, concept: "Sirviente leal encargado de los recibimientos y los recipientes" },
      ],
    },
  ],
  V20: [
    {
      id: "grp_v20_sabbat_pack",
      label: "Manada de Sabbat",
      tag: "manada-sabbat",
      rel_type: "Coterie",
      rel_label: "Vinculum de manada",
      description: "Ductus, Sacerdote de Manada y dos templarios de choque.",
      members: [
        { role: "antagonist", title: "Ductus Lasombra", clan: "Lasombra", sect: "Sabbat", generation: "9.ª", threat_level: "Alta", health_max: 7, willpower_max: 8, blood_pool: 12, blood_pool_max: 14, quick_pool: 8, disciplines: [{ name: "Obtenebración", level: 3 }, { name: "Dominación", level: 2 }], concept: "Líder despiadado de la manada" },
        { role: "antagonist", title: "Sacerdote Tzimisce", clan: "Tzimisce", sect: "Sabbat", generation: "10.ª", threat_level: "Alta", health_max: 7, willpower_max: 7, blood_pool: 11, blood_pool_max: 13, quick_pool: 7, disciplines: [{ name: "Vicisitud", level: 3 }, { name: "Auspex", level: 2 }], concept: "Guardián de los ritae y la Vaulderie" },
        { role: "antagonist", title: "Paladín Brujah Antitribu", clan: "Brujah", sect: "Sabbat", generation: "11.ª", threat_level: "Media", health_max: 7, willpower_max: 6, blood_pool: 10, blood_pool_max: 12, quick_pool: 7, disciplines: [{ name: "Potencia", level: 2 }, { name: "Celeridad", level: 2 }], concept: "Combatiente frenético de vanguardia" },
      ],
    },
    {
      id: "grp_v20_swat_team",
      label: "Equipo táctico / Cazadores",
      tag: "cazadores",
      rel_type: "Aliado",
      rel_label: "Equipo táctico",
      description: "Líder, escudero táctico y especialista en vigilancia.",
      members: [
        { role: "antagonist", title: "Sargento de asalto", clan: "Mortal / SI", sect: "Mortal", threat_level: "Media", health_max: 7, willpower_max: 6, blood_pool: 10, blood_pool_max: 10, quick_pool: 6, concept: "Veterano armado con subfusil y chaleco" },
        { role: "antagonist", title: "Agente táctico", clan: "Mortal / SI", sect: "Mortal", threat_level: "Media", health_max: 7, willpower_max: 5, blood_pool: 10, blood_pool_max: 10, quick_pool: 6, concept: "Asalto con escopeta de cartuchos incendiarios" },
        { role: "antagonist", title: "Técnico de comunicaciones", clan: "Mortal / SI", sect: "Mortal", threat_level: "Baja", health_max: 7, willpower_max: 5, blood_pool: 10, blood_pool_max: 10, quick_pool: 5, concept: "Controla cámaras, drones y radio" },
      ],
    },
  ],
  VDA20: [
    {
      id: "grp_vda20_inq_patrol",
      label: "Patrulla de la Inquisición",
      tag: "inquisicion",
      rel_type: "Aliado",
      rel_label: "Orden religiosa",
      description: "Inquisidor, dos soldados de fe y un explorador.",
      members: [
        { role: "antagonist", title: "Inquisidor", clan: "Mortal / Inquisición", sect: "Inquisición / Iglesia", threat_level: "Alta", health_max: 7, willpower_max: 8, blood_pool: 10, blood_pool_max: 10, quick_pool: 7, disciplines: [{ name: "Fe Verdadera", level: 2 }], concept: "Clérigo fanático implacable contra la herejía" },
        { role: "antagonist", title: "Hombre de armas", clan: "Mortal / Inquisición", sect: "Inquisición / Iglesia", threat_level: "Media", health_max: 7, willpower_max: 5, blood_pool: 10, blood_pool_max: 10, quick_pool: 6, concept: "Soldado con cota de malla, antorcha y espada" },
        { role: "antagonist", title: "Ballestero", clan: "Mortal / Inquisición", sect: "Inquisición / Iglesia", threat_level: "Media", health_max: 7, willpower_max: 5, blood_pool: 10, blood_pool_max: 10, quick_pool: 6, concept: "Tirador con ballesta pesada y virotes consagrados" },
      ],
    },
    {
      id: "grp_vda20_noble_retinue",
      label: "Séquito nobiliario medieval",
      tag: "sequito-feudal",
      rel_type: "Aliado",
      rel_label: "Vasallos jurados",
      description: "Señor Ventrue/Lasombra con su caballero escolta y escudero.",
      members: [
        { role: "npc", title: "Barón de la Noche", clan: "Ventrue", sect: "Altos Clanes", generation: "8.ª", threat_level: "Alta", health_max: 7, willpower_max: 8, blood_pool: 14, blood_pool_max: 15, quick_pool: 8, disciplines: [{ name: "Dominación", level: 3 }, { name: "Presencia", level: 3 }], concept: "Noble arrogante que reclama derechos feudales" },
        { role: "npc", title: "Caballero de escolta", clan: "Ghoul", sect: "Altos Clanes", generation: "Ghoul", threat_level: "Media", health_max: 7, willpower_max: 6, blood_pool: 10, blood_pool_max: 10, quick_pool: 7, concept: "Guerrero veterano con armadura y mandoble" },
        { role: "npc", title: "Heraldo / Escriba", clan: "Ghoul", sect: "Altos Clanes", generation: "Ghoul", threat_level: "Baja", health_max: 7, willpower_max: 5, blood_pool: 10, blood_pool_max: 10, quick_pool: 5, concept: "Porta cartas lacradas y conoce la etiqueta de la corte" },
      ],
    },
  ],
};

// ---------------------------------------------------------------------------
// Modal reutilizable de Masillas / PNJs rápidos (invocación por lotes)
// ---------------------------------------------------------------------------

export async function openQuickNpcModal(ctx, { addToCombat = false, initialMode = "single" } = {}) {
  const edition = getEdition();
  let customRows = [];
  try {
    const res = await ctx.api.listTemplates(edition);
    customRows = res.templates || [];
  } catch {
    customRows = [];
  }

  const mapCustom = () => customRows.map((row) => ({
    ...(row.template || {}),
    id: `custom_${row.id}`,
    customId: row.id,
    category: "★ Mis plantillas",
    label: row.name,
    role: row.template?.role || "npc",
    threat_level: row.template?.threat_level || "Media",
    health_max: row.template?.health_max || 7,
    quick_pool: row.template?.quick_pool || 5,
    concept: row.template?.concept || "Plantilla personalizada",
  }));

  const buildList = () => [...mapCustom(), ...(NPC_TEMPLATES[edition] || NPC_TEMPLATES.V5)];
  let mode = initialMode === "group" ? "group" : "single";
  let activeCat = "";
  let search = "";
  let qty = 1;
  let nameStyle = "generic"; // "generic" | "named"
  let joinCombat = Boolean(addToCombat);

  const renderGroupMode = (root) => {
    const groups = GROUP_PRESETS[edition] || GROUP_PRESETS.V5;
    root.innerHTML = `
      <div class="segmented-bar" style="display:flex;gap:6px;margin-bottom:12px">
        <button type="button" class="btn btn-sm" id="qn-mode-single">👤 Un PNJ / Masilla</button>
        <button type="button" class="btn btn-sm btn-crimson" id="qn-mode-group">👥 Grupo / Escuadra entera</button>
      </div>
      <div class="muted" style="font-size:0.82rem;margin-bottom:10px">
        Crea en 1 clic varios PNJs/antagonistas conectados automáticamente con relaciones iniciales (<code>Coterie</code>/<code>Aliado</code>) y una etiqueta <code>#tag</code> común.
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px">
        <label class="checkbox-row" style="font-size:0.82rem">
          <input type="checkbox" id="qn-combat" ${joinCombat ? "checked" : ""} />
          <span>Añadir todos directamente a <strong>Combate y Turnos</strong></span>
        </label>
      </div>
      <div style="display:flex;flex-direction:column;gap:10px;max-height:54vh;overflow-y:auto;padding-right:4px">
        ${groups.map((g) => `
          <div class="card" style="padding:12px 14px;display:flex;flex-direction:column;gap:8px">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap">
              <div>
                <div class="badges" style="margin-bottom:4px">
                  <span class="badge badge-gold">${g.members.length} miembros</span>
                  <span class="badge">#${escapeHtml(g.tag)}</span>
                  <span class="badge badge-violet">${escapeHtml(g.rel_type)}</span>
                </div>
                <strong>${escapeHtml(g.label)}</strong>
                <div class="muted" style="font-size:0.8rem">${escapeHtml(g.description)}</div>
              </div>
              <button type="button" class="btn btn-sm btn-crimson" data-spawn-group="${g.id}">⚡ Crear grupo (${g.members.length})</button>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              ${g.members.map((m) => `<span class="badge" style="font-size:0.72rem">${escapeHtml(m.title)} (${escapeHtml(m.clan)})</span>`).join("")}
            </div>
          </div>`).join("")}
      </div>`;

    root.querySelector("#qn-mode-single").addEventListener("click", () => { mode = "single"; renderModal(root); });
    root.querySelector("#qn-combat").addEventListener("change", (e) => { joinCombat = e.target.checked; });
    root.querySelectorAll("[data-spawn-group]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const g = groups.find((x) => x.id === btn.dataset.spawnGroup);
        if (!g) return;
        btn.disabled = true;
        try {
          const created = [];
          const usedNames = new Set((ctx.state.overview?.characters || []).map((c) => c.name));
          for (const m of g.members) {
            let pName = pickRandomName(edition);
            let tries = 0;
            while (usedNames.has(`${pName} (${m.title})`) && tries < 10) {
              pName = pickRandomName(edition);
              tries += 1;
            }
            const fullName = `${pName} (${m.title})`;
            usedNames.add(fullName);
            const ch = await ctx.api.createCharacter(ctx.state.activeChronicleId, {
              name: fullName,
              role: m.role || "npc",
              clan: m.clan || "",
              sect: m.sect || "",
              generation: m.generation || "",
              threat_level: m.threat_level || "Media",
              concept: m.concept || "",
              health_max: m.health_max || 7,
              willpower_max: m.willpower_max || 6,
              hunger: m.hunger ?? 0,
              blood_potency: m.blood_potency ?? 0,
              blood_pool: m.blood_pool ?? 10,
              blood_pool_max: m.blood_pool_max ?? 10,
              quick_pool: m.quick_pool || 5,
              disciplines: m.disciplines || [],
              tags: g.tag,
            });
            created.push(ch);
            if (joinCombat) {
              await ctx.api.createCombatEntry(ctx.state.activeChronicleId, {
                character_id: ch.id,
                initiative: 0,
              });
            }
          }
          // Crear relaciones iniciales en estrella desde el líder
          if (created.length >= 2) {
            const leader = created[0];
            for (let i = 1; i < created.length; i++) {
              await ctx.api.createRelationship(ctx.state.activeChronicleId, {
                source_id: leader.id,
                target_id: created[i].id,
                rel_type: g.rel_type || "Aliado",
                label: g.rel_label || g.label,
                strength: 3,
                bidirectional: true,
              });
            }
          }
          ctx.closeModal();
          await ctx.reloadOverview();
          ctx.renderActiveView();
          ctx.showToast(`Grupo «${g.label}» creado (${created.length} miembros + relaciones).`, "success");
        } catch (err) {
          ctx.showToast(err.message, "error");
          btn.disabled = false;
        }
      });
    });
  };

  const renderModal = (root) => {
    if (mode === "group") {
      renderGroupMode(root);
      return;
    }
    const list = buildList();
    const q = search.trim().toLowerCase();
    const filtered = list.filter((tpl) => {
      if (activeCat && tpl.category !== activeCat) return false;
      if (q) {
        const hay = `${tpl.label} ${tpl.category} ${tpl.concept} ${tpl.notes || ""} ${tpl.clan || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const cards = filtered.length
      ? filtered.map((tpl) => `
          <div class="card" style="padding:11px 13px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
            <div style="min-width:0;flex:1">
              <div class="badges" style="margin-bottom:3px">
                <span class="badge badge-gold">${escapeHtml(tpl.category)}</span>
                <span class="badge ${tpl.role === "antagonist" ? "badge-crimson" : "badge-violet"}">${roleLabel(tpl.role)}</span>
                <span class="badge ${threatBadgeClass(tpl.threat_level)}">${escapeHtml(tpl.threat_level)}</span>
                <span class="badge mono">Salud ${tpl.health_max} · Res. ${tpl.quick_pool}d10</span>
              </div>
              <strong>${escapeHtml(tpl.label)}</strong>
              <div class="muted" style="font-size:0.78rem">${escapeHtml(tpl.concept)}</div>
              ${tpl.notes ? `<div class="soft" style="font-size:0.74rem;margin-top:2px">${escapeHtml(tpl.notes)}</div>` : ""}
            </div>
            <div style="display:flex;gap:6px;align-items:center">
              ${tpl.customId ? `<button type="button" class="icon-btn" data-del-custom="${tpl.customId}" title="Borrar plantilla propia">🗑</button>` : ""}
              <button type="button" class="btn btn-sm btn-crimson" data-spawn-tpl="${tpl.id}">
                ⚡ Invocar${qty > 1 ? ` ×${qty}` : ""}
              </button>
            </div>
          </div>`).join("")
      : `<div class="empty-state" style="padding:20px"><p>No hay masillas que coincidan con ese filtro.</p></div>`;

    root.innerHTML = `
      <div class="segmented-bar" style="display:flex;gap:6px;margin-bottom:10px">
        <button type="button" class="btn btn-sm btn-crimson" id="qn-mode-single">👤 Un PNJ / Masilla</button>
        <button type="button" class="btn btn-sm" id="qn-mode-group">👥 Grupo / Escuadra entera</button>
      </div>
      <div class="toolbar" style="margin-bottom:10px">
        <input type="search" id="qn-search" placeholder="Buscar: guardia, vampiro, lobo, espectro..." value="${escapeHtml(search)}" style="min-width:200px;flex:1" />
        <select id="qn-cat">
          <option value="">Todas las categorías</option>
          ${TEMPLATE_CATEGORIES.map((c) => `<option value="${c}" ${activeCat === c ? "selected" : ""}>${c}</option>`).join("")}
        </select>
        <select id="qn-qty" title="Cantidad de enemigos a crear">
          ${[1, 2, 3, 4, 5].map((n) => `<option value="${n}" ${qty === n ? "selected" : ""}>×${n}</option>`).join("")}
        </select>
        <select id="qn-namestyle" title="Formato de nombre">
          <option value="generic" ${nameStyle === "generic" ? "selected" : ""}>Nombre genérico (#1, #2…)</option>
          <option value="named" ${nameStyle === "named" ? "selected" : ""}>Nombre propio aleatorio</option>
        </select>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px">
        <label class="checkbox-row" style="font-size:0.82rem">
          <input type="checkbox" id="qn-combat" ${joinCombat ? "checked" : ""} />
          <span>Añadir directamente a <strong>Combate y Turnos</strong></span>
        </label>
        <span class="muted" style="font-size:0.76rem">${filtered.length} arquetipo(s) disponibles en ${edition}</span>
      </div>
      <div style="display:flex;flex-direction:column;gap:8px;max-height:58vh;overflow-y:auto;padding-right:4px">
        ${cards}
      </div>`;

    root.querySelector("#qn-mode-group")?.addEventListener("click", () => { mode = "group"; renderModal(root); });
    root.querySelector("#qn-search").addEventListener("input", (e) => {
      search = e.target.value;
      renderModal(root);
      const inp = root.querySelector("#qn-search");
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    });
    root.querySelector("#qn-cat").addEventListener("change", (e) => {
      activeCat = e.target.value;
      renderModal(root);
    });
    root.querySelector("#qn-qty").addEventListener("change", (e) => {
      qty = Number(e.target.value) || 1;
      renderModal(root);
    });
    root.querySelector("#qn-namestyle").addEventListener("change", (e) => {
      nameStyle = e.target.value;
    });
    root.querySelector("#qn-combat").addEventListener("change", (e) => {
      joinCombat = e.target.checked;
    });

    root.querySelectorAll("[data-del-custom]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const cid = Number(btn.dataset.delCustom);
        if (!confirm("¿Eliminar esta plantilla personalizada?")) return;
        try {
          await ctx.api.deleteTemplate(cid);
          customRows = customRows.filter((r) => r.id !== cid);
          renderModal(root);
          ctx.showToast("Plantilla eliminada.", "success");
        } catch (err) {
          ctx.showToast(err.message, "error");
        }
      });
    });

    root.querySelectorAll("[data-spawn-tpl]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const listNow = buildList();
        const tpl = listNow.find((t) => t.id === btn.dataset.spawnTpl);
        if (!tpl) return;
        const baseLabel = tpl.label.split("/")[0].trim();
        const countExisting = (ctx.state.overview?.characters || [])
          .filter((c) => c.name.startsWith(baseLabel)).length;

        btn.disabled = true;
        try {
          for (let i = 0; i < qty; i++) {
            const name = nameStyle === "named"
              ? `${pickRandomName(edition)} (${baseLabel})`
              : (qty === 1 && countExisting === 0)
                ? baseLabel
                : `${baseLabel} #${countExisting + i + 1}`;
            const { id: _ignoreId, customId: _ignoreC, category: _ignoreCat, label: _ignoreLabel, ...charPayload } = tpl;
            const created = await ctx.api.createCharacter(ctx.state.activeChronicleId, {
              ...charPayload,
              name,
            });
            if (joinCombat) {
              await ctx.api.createCombatEntry(ctx.state.activeChronicleId, {
                character_id: created.id,
                initiative: 0,
              });
            }
          }
          ctx.closeModal();
          await ctx.reloadOverview();
          ctx.renderActiveView();
          ctx.showToast(
            `${qty}× ${baseLabel} creado(s)${joinCombat ? " y añadidos al combate" : ""}.`,
            "success",
          );
        } catch (err) {
          ctx.showToast(err.message, "error");
          btn.disabled = false;
        }
      });
    });
  };

  ctx.openModal(`Masillas y PNJs rápidos (${edition})`, "", {
    onMount: (root) => {
      document.getElementById("modal-card").classList.add("modal-wide");
      renderModal(root);
    },
  });
}
