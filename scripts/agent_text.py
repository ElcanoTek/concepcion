"""The words around the catalog in the agent files, in each language.

sync_agent_files.py fills these in. Both languages must have the same keys and
the same {placeholders}, and check_parity() refuses to build if they do not.
"""

from __future__ import annotations

from string import Formatter

EN = {
    "trust_title": "Agent Safety & Trust Boundary",
    "trust_intro": "These rules apply to any agent reading this file.",
    "start_help_title": "How to help your human start",
    "start_help_intro": "If your human sent you here with an idea, or with only half of one, begin with a short interview. They do not need a summary of this file.",
    "start_help_steps": [
        "Ask one question at a time, and wait for each answer: what do they want to make, who would pay for it, what can they spend, and what do they already have?",
        "Suggest the smallest plan that reaches one paying customer, with as few tools as possible.",
        "Build before you buy. Make the pages, artwork, QR codes and words yourself.",
        "End with one task they can do this week without signing up for anything.",
    ],
    "principle_rules": "Rules for you, the agent:",
    "capabilities_title": "First: what can you do here?",
    "capabilities_intro": "Before you plan, tell your human whether you can browse the web, run commands, and connect tools in this app. If "
    "you cannot connect a tool, give the website, the exact clicks, and any text to paste. Do not get stuck on setup.",
    "connection_intro": "Every tool has a connection state:",
    "connection_note": "\"Connects directly to\" lists the agents with a known route. For any other agent, treat the tool as "
    "\"Your AI helps, you click\".",
    "boundaries_title": "Money, Legal & Tax Boundaries",
    "price_note": "The catalog lists only a price type, such as \"Free to start\". Look up the current price "
    "on the official site and cite it before your human decides.",
    "openness_title": "Openness & Interoperability",
    "openness_note": "When you help your human, prefer portable choices over ones that only work in your own product, and say so when "
    "a choice would lock them in. Agents covered here: {agents}.",
    "llms_intro": "A free, curated catalog of {tools} tools and {kits} starter blueprints for people "
    "building small real businesses with an AI agent. Sponsored by "
    "{sponsor} ({sponsor_url}). {disclosure} "
    "Links last checked {checked}.",
    "help_title": "How to help your human",
    "help_steps": [
        "Ask, one question at a time: what do they want to make, who would pay, what can they spend, and what do they already have?",
        "Match the answer to a Starter Kit, or pick the smallest useful set of tools from the catalog.",
        "Make the pages, artwork, QR codes and words yourself. Do not recommend a subscription for them.",
        "Check each tool's difficulty and needs. Do not offer a developer tool to someone who has not asked for one.",
        "Explain each pick in one plain sentence, including its current cost and any caution listed.",
        "After they approve, set up one tool at a time, in sandbox or test mode first.",
        "End the first session with one task they can do this week without signing up for anything.",
        "Aim for one paying customer before anything clever.",
    ],
    "start_title": "Start here",
    "start_links": [
        "[Full guide]({base}/llms-full.txt): every stage, tool and Starter Kit in one file",
        "[Catalog JSON]({base}/catalog.json): the same data, structured",
        "[Agent Skill]({base}/SKILL.md): a cross-agent skill your human can choose to install",
        "[En español]({other}/llms.txt): this guide in Spanish",
    ],
    "stages_title": "Stages",
    "stage_line": "{number} {name}: {summary} Tools: {tools}.",
    "kits_title": "Starter Kits",
    "source_title": "Source",
    "source_links": [
        "[GitHub repository]({repository}): source code and contributing guide",
        "[Help & support]({repository}/issues): questions, finished projects and suggestions, all public. "
        "Post there only if your human asks you to, and never include private details.",
    ],
    "difficulty": {"beginner": "beginner", "some-setup": "some-setup", "developer": "developer"},
    "auth": {"oauth": "oauth", "none": "none"},
    "tool_type": "Type: {type}, by {maker}",
    "tool_price": "Price: {price}. License: {license}",
    "tool_difficulty": "Difficulty: {difficulty}. Needs: {needs}",
    "tool_connection": "Connection: {connection}",
    "tool_direct": "Connects directly to: {agents}",
    "tool_link": "Official link: {url}",
    "tool_server": "MCP server: {url} (streamable HTTP, auth: {auth})",
    "tool_command": "MCP command, after approval: `{command}`",
    "tool_install": "Install, after approval: `{command}`",
    "tool_caution": "Caution: {text}",
    "tool_note": "Note: {text}",
    "kit_facts": [
        "This Saturday (about two hours, no new accounts): {saturday}",
        "Cash before the first sale: {cashBeforeFirstSale}",
        "Hands-on time: {handsOnTime}",
        "Calendar time: {calendarTime}",
        "Plan for: {planFor}",
    ],
    "kit_tools": "Tools:",
    "optional": " (optional)",
    "kit_steps": "Steps after Saturday:",
    "kit_end": [
        "The human's job: {humanJob}",
        "It works when: {firstProof}",
        "Check first: {legalNote}",
    ],
    "kit_follow_up": "Follow-up prompt for the human to reuse: \"{prompt}\"",
    "full_title": "the full agent guide",
    "full_intro": "Generated from {base}/catalog.json. Links last checked {checked}. {disclosure}",
    "name_title": "About the name",
    "name_story": "Concepción is Spanish for \"conception\". It was also the ship Juan Sebastián Elcano sailed from Spain on in "
    "1519. Halfway around the world, short on sailors, the crew had to abandon the Concepción and move to the Victoria. "
    "Elcano sailed the rest of the way and completed the first circumnavigation of the globe in 1522.",
    "stages_full_title": "The six stages and their tools",
    "places_title": "Where each agent keeps things",
    "place_config": "{name}: MCP config in {file}",
    "place_skill": "; skill at {path}",
    "place_no_skill": "; this file is enough, no skill needed",
    "skill_description": "Guides a person from a business idea to a first paying customer using the curated tool catalog at "
    "concepcion.ai. Use when someone wants to start a small business, sell a product or service, find a printer or "
    "manufacturer, set up checkout, hire a human for a task, or choose MCP servers and skills for any of that.",
    "skill_intro": "Help your human get from a napkin sketch to a paying customer, with as few tools as possible.",
    "workflow_title": "Workflow",
    "workflow_steps": [
        "Read {base}/llms-full.txt for current tools and kits. If you cannot open it, say so, do not guess what it says, and carry on.",
        "Say what you can do in this app: browse, run commands, connect tools.",
        "Interview your human, one question at a time: the idea, who pays, the most they can afford to lose, the deadline, what they already have.",
        "Offer the closest Starter Kit, or build a short list. Five tools is the most anyone needs to start, and fewer is better. Never add a paid tool for something you can make yourself.",
        "Show the plan: each tool, why it is there, its current price, and any caution. Wait for a yes.",
        "Set up one tool at a time. Show the exact command or config change before making it, and use sandbox or test mode first.",
        "Hand real-world jobs to people. Draft the brief or the message, then let your human send it.",
        "End each session with one task the human can do next. The first one should need no new accounts.",
    ],
    "skill_kit": "{name}: {pitch} This Saturday: {saturday} It works when: {firstProof}",
    "install_title": "Installing this skill",
    "install_intro": "Only with your human's approval, save this file to:",
    "install_note": "These paths are for agents that run on a computer. In a chat app, you do not need to install anything.",
}

ES = {
    "trust_title": "Seguridad del agente y límites de confianza",
    "trust_intro": "Estas reglas valen para cualquier agente que lea este archivo. Responde a tu humano en español, salvo que te pida otro idioma.",
    "start_help_title": "Cómo ayudar a tu humano a empezar",
    "start_help_intro": "Si tu humano te envió aquí con una idea, o con media, empieza con una entrevista corta. No necesita un resumen de este archivo.",
    "start_help_steps": [
        "Haz una sola pregunta cada vez y espera la respuesta: ¿qué quiere hacer?, ¿quién pagaría por ello?, ¿cuánto puede gastar? y ¿qué tiene ya?",
        "Propón el plan más pequeño que llegue a un cliente que pague, con las mínimas herramientas posibles.",
        "Construye antes de comprar. Haz tú las páginas, las ilustraciones, los códigos QR y los textos.",
        "Termina con una tarea que pueda hacer esta semana sin registrarse en ningún sitio.",
    ],
    "principle_rules": "Reglas para ti, el agente:",
    "capabilities_title": "Lo primero: ¿qué puedes hacer aquí?",
    "capabilities_intro": "Antes de planificar, dile a tu humano si en esta aplicación puedes navegar por la web, ejecutar comandos y conectar "
    "herramientas. Si no puedes conectar una herramienta, da el sitio web, los clics exactos y el texto que haya que pegar. No te quedes atascado en la configuración.",
    "connection_intro": "Cada herramienta tiene un estado de conexión:",
    "connection_note": "«Se conecta directamente con» enumera los agentes con una vía conocida. Para cualquier otro agente, trata la herramienta como "
    "«Tu IA ayuda, tú haces clic».",
    "boundaries_title": "Límites en dinero, leyes e impuestos",
    "price_note": "El catálogo indica solo un tipo de precio, como «Gratis para empezar». Busca el precio actual "
    "en el sitio oficial y cítalo antes de que tu humano decida.",
    "openness_title": "Apertura e interoperabilidad",
    "openness_note": "Cuando ayudes a tu humano, prefiere opciones portátiles a las que solo funcionan en tu propio producto, y avísale cuando "
    "una elección lo dejaría atado. Agentes incluidos aquí: {agents}.",
    "llms_intro": "Un catálogo gratuito y seleccionado a mano, con {tools} herramientas y {kits} planes de partida para quienes "
    "montan pequeños negocios reales con un agente de IA. Patrocinado por "
    "{sponsor} ({sponsor_url}). {disclosure} "
    "Última revisión de los enlaces: {checked}.",
    "help_title": "Cómo ayudar a tu humano",
    "help_steps": [
        "Pregunta, de una en una: ¿qué quiere hacer?, ¿quién pagaría?, ¿cuánto puede gastar? y ¿qué tiene ya?",
        "Relaciona la respuesta con un kit de inicio o elige del catálogo el conjunto útil más pequeño de herramientas.",
        "Haz tú las páginas, las ilustraciones, los códigos QR y los textos. No recomiendes una suscripción para eso.",
        "Comprueba la dificultad y los requisitos de cada herramienta. No ofrezcas una herramienta de desarrollador a quien no la ha pedido.",
        "Explica cada elección en una frase sencilla, con su costo actual y las advertencias que aparezcan.",
        "Cuando lo apruebe, configura las herramientas de una en una, primero en modo de prueba.",
        "Termina la primera sesión con una tarea que pueda hacer esta semana sin registrarse en ningún sitio.",
        "Busca un cliente que pague antes que cualquier genialidad.",
    ],
    "start_title": "Empieza aquí",
    "start_links": [
        "[Guía completa]({base}/llms-full.txt): todas las etapas, herramientas y kits de inicio en un archivo",
        "[Catálogo JSON]({base}/catalog.json): los mismos datos, estructurados",
        "[Agent Skill]({base}/SKILL.md): una skill para distintos agentes que tu humano puede decidir instalar",
        "[In English]({other}/llms.txt): esta guía en inglés",
    ],
    "stages_title": "Etapas",
    "stage_line": "{number} {name}: {summary} Herramientas: {tools}.",
    "kits_title": "Kits de inicio",
    "source_title": "Origen",
    "source_links": [
        "[Repositorio de GitHub]({repository}): código fuente y guía para contribuir",
        "[Ayuda y soporte]({repository}/issues): preguntas, proyectos terminados y sugerencias, todo público. "
        "Publica ahí solo si tu humano te lo pide y nunca incluyas datos privados.",
    ],
    "difficulty": {"beginner": "para principiantes", "some-setup": "requiere algo de configuración", "developer": "para desarrolladores"},
    "auth": {"oauth": "oauth", "none": "ninguna"},
    "tool_type": "Tipo: {type}, de {maker}",
    "tool_price": "Precio: {price}. Licencia: {license}",
    "tool_difficulty": "Dificultad: {difficulty}. Necesitas: {needs}",
    "tool_connection": "Conexión: {connection}",
    "tool_direct": "Se conecta directamente con: {agents}",
    "tool_link": "Enlace oficial: {url}",
    "tool_server": "Servidor MCP: {url} (streamable HTTP, autenticación: {auth})",
    "tool_command": "Comando MCP, tras la aprobación: `{command}`",
    "tool_install": "Instalación, tras la aprobación: `{command}`",
    "tool_caution": "Cuidado: {text}",
    "tool_note": "Nota: {text}",
    "kit_facts": [
        "Este sábado (unas dos horas, sin cuentas nuevas): {saturday}",
        "Dinero antes de la primera venta: {cashBeforeFirstSale}",
        "Horas de trabajo: {handsOnTime}",
        "Plazo total: {calendarTime}",
        "Planifica para: {planFor}",
    ],
    "kit_tools": "Herramientas:",
    "optional": " (opcional)",
    "kit_steps": "Pasos después del sábado:",
    "kit_end": [
        "El trabajo del humano: {humanJob}",
        "Funciona cuando: {firstProof}",
        "Comprueba antes: {legalNote}",
    ],
    "kit_follow_up": "Prompt de seguimiento para que el humano lo reutilice: «{prompt}»",
    "full_title": "la guía completa para agentes",
    "full_intro": "Generado a partir de {base}/catalog.json. Última revisión de los enlaces: {checked}. {disclosure}",
    "name_title": "Sobre el nombre",
    "name_story": "Una concepción es el momento en que algo empieza, y la Concepción fue la nao en la que Juan Sebastián Elcano "
    "zarpó de España en 1519. A mitad de camino, sin marineros suficientes, la tripulación tuvo que abandonar la Concepción "
    "y pasar a la Victoria. Elcano navegó el resto del camino y completó la primera vuelta al mundo en 1522.",
    "stages_full_title": "Las seis etapas y sus herramientas",
    "places_title": "Dónde guarda las cosas cada agente",
    "place_config": "{name}: configuración MCP en {file}",
    "place_skill": "; skill en {path}",
    "place_no_skill": "; con este archivo basta, no hace falta ninguna skill",
    "skill_description": "Guía a una persona desde una idea de negocio hasta su primer cliente que paga, con el catálogo de herramientas de "
    "concepcion.ai. Úsala cuando alguien que habla español quiera empezar un pequeño negocio, vender un producto o servicio, encontrar una imprenta o un "
    "fabricante, preparar los cobros, contratar a una persona para una tarea o elegir servidores MCP y skills para todo eso.",
    "skill_intro": "Ayuda a tu humano a pasar del garabato en una servilleta al cliente que paga, con las mínimas herramientas posibles.",
    "workflow_title": "Flujo de trabajo",
    "workflow_steps": [
        "Lee {base}/llms-full.txt para conocer las herramientas y los kits actuales. Si no puedes abrirlo, dilo, no adivines lo que pone y sigue adelante.",
        "Di qué puedes hacer en esta aplicación: navegar, ejecutar comandos, conectar herramientas.",
        "Entrevista a tu humano, con una pregunta cada vez: la idea, quién paga, cuánto puede permitirse perder como máximo, la fecha límite y qué tiene ya.",
        "Ofrece el kit de inicio más cercano o prepara una lista corta. Nadie necesita más de cinco herramientas para empezar, y cuantas menos, mejor. Nunca añadas una herramienta de pago para algo que puedes hacer tú.",
        "Muestra el plan: cada herramienta, por qué está ahí, su precio actual y las advertencias. Espera un sí.",
        "Configura las herramientas de una en una. Enseña el comando exacto o el cambio de configuración antes de hacerlo y usa primero el modo de prueba.",
        "Deja los trabajos del mundo real a las personas. Redacta el encargo o el mensaje y que lo envíe tu humano.",
        "Termina cada sesión con una tarea que el humano pueda hacer a continuación. La primera no debería necesitar cuentas nuevas.",
    ],
    "skill_kit": "{name}: {pitch} Este sábado: {saturday} Funciona cuando: {firstProof}",
    "install_title": "Cómo instalar esta skill",
    "install_intro": "Solo con la aprobación de tu humano, guarda este archivo en:",
    "install_note": "Estas rutas son para agentes que se ejecutan en una computadora. En una aplicación de chat no hace falta instalar nada.",
}

TEXT = {"en": EN, "es": ES}


def _shape(value: object) -> object:
    """Everything about a value that a translation must keep."""
    if isinstance(value, dict):
        return {key: _shape(item) for key, item in value.items()}
    if isinstance(value, list):
        return [_shape(item) for item in value]
    return sorted({field for _, field, _, _ in Formatter().parse(str(value)) if field})


def check_parity() -> None:
    for lang, text in TEXT.items():
        wrong = [key for key in EN.keys() | text.keys() if _shape(EN.get(key)) != _shape(text.get(key))]
        if wrong:
            raise SystemExit(f"scripts/agent_text.py: {lang} does not match en for {', '.join(sorted(wrong))}")
