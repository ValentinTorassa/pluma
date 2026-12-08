/**
 * Figuras que el contenido puede usar con `::figure{name="…"}`. Es la allowlist
 * del pipeline: un nombre que no está acá no se renderiza. Cada nombre tiene
 * su componente (client) en components/FigureSlot.tsx.
 */
export type FigureDefinition = {
  /** Descripción accesible (aria-label del dibujo) */
  label: string;
  /** Ocupa la columna ancha del artículo */
  wide: boolean;
  /** Pie por defecto (el de la maqueta) si la directiva no trae `caption` */
  caption?: string;
  /** aria-label de la versión chica del home, si la figura la tiene */
  mini?: string;
};

const DEFINITIONS = {
  "gitops-signal": {
    label: "El mismo manifest inseguro ante dos configuraciones del namespace: sin restricted corren los Pods privilegiados; con restricted se crea el Deployment pero Pod Security rechaza los Pods.",
    wide: true,
    mini: "De Git al cluster: el manifest inseguro se sincroniza y deja Pods privilegiados con la raíz del nodo montada.",
    caption: "Laboratorio local con kind y kubectl apply; no configuré checks obligatorios para el merge.",
  },
  "gitops-gates": {
    label: "Cinco estaciones muestran la evidencia del laboratorio: firma, política, RBAC, admisión y resultado en los pods. Se puede seleccionar cada una para leer su salida.",
    wide: true,
    caption: "Resultados del lab local: la firma falló, Kyverno detectó dos violaciones y Pod Security rechazó los Pods.",
  },
  "gitops-rbac": {
    label: "El mismo manifest intenta crear un nuevo administrador del cluster. Una cuenta con cluster-admin lo logra; una cuenta con Role limitado a prod recibe Forbidden.",
    wide: true,
    caption: "La cuenta amplia aplicó el manifest. La acotada recibió Forbidden en un dry-run.",
  },
  "gitops-drift": {
    label: "Git dice dos réplicas e imagen fijada. Un cambio manual deja cinco réplicas e imagen latest; kubectl diff lo muestra y un sync explícito restaura Git. Abajo, un rollback se representa como git revert y nuevo sync.",
    wide: true,
    caption: "El script volvió a sincronizar de forma explícita. No simulé self-heal automático.",
  },
  "evidence-stack": {
    label: "Tres documentos en perspectiva: un laboratorio, una contribución y un informe. Cada uno muestra una tarea y también su límite.",
    wide: true,
    mini: "Tres hojas en perspectiva: lab, contribución e informe. Cada una deja una evidencia distinta del trabajo.",
    caption: "Elegí una hoja. La evidencia vale por lo que deja comprobar y por el límite que aclara.",
  },
  "role-proof": {
    label: "Tres ejemplos de roles: SOC, AppSec y Cloud. Para cada uno cambia la tarea, la evidencia útil y el límite de lo probado.",
    wide: true,
    caption: "Ejemplos de un entorno de práctica; no son requisitos universales de contratación.",
  },
  "git-history": {
    label: "Cuatro commits de un repo: el .env entra en el segundo y sale del último, que es HEAD. Un clone se lleva todos.",
    wide: true,
    caption: "Repo de ejemplo. Cada hoja es la foto que guarda un commit.",
    mini: "Tres commits. El .env está en los dos primeros y sale del último, que es HEAD.",
  },
  "scanner-race": {
    label: "Línea de tiempo de 30 minutos desde el push: los scanners leen la key en los primeros 6 minutos y la usan cuatro veces antes de que te des cuenta. El tramo rojo es cuánto estuvo expuesta.",
    wide: true,
    mini: "Línea de tiempo del push: los scanners leen la key a los 4 minutos y la usan cuatro veces antes de que te des cuenta.",
    caption: "Tiempos ilustrativos. Varían según el tipo de secreto.",
  },
  "rotate-vs-clean": {
    label: "La key en el proveedor conectada con tres copias: tu repo, un fork y el clone de un bot. Rotar primero la invalida en todas.",
    wide: true,
    mini: "La key del proveedor y las tres copias que la tienen: rotarla la invalida en todas a la vez.",
    caption: "Los minutos son un ejemplo: reescribir, forzar el push y avisarle al equipo lleva su rato.",
  },
  chmod: {
    label: "Permisos de config.env: dueño, grupo y otros, cada uno con leer, escribir y ejecutar, y su valor octal.",
    wide: false,
    mini: "Los nueve permisos de un archivo: 777 los abre todos y 640 deja sólo al dueño y al grupo.",
  },
  "bind-scope": {
    label: "Un servidor escuchando en el puerto 3000. En 0.0.0.0 otra máquina de la red se baja el .env; en 127.0.0.1 solo llega el navegador de la misma máquina. El router corta lo que viene de internet.",
    wide: true,
    caption: "Red de ejemplo. El router corta lo que entra de internet mientras nadie le abra el puerto.",
    mini: "Un puerto en 0.0.0.0 le contesta a otra máquina de la red; en 127.0.0.1, a nadie más.",
  },
  "term-vs-kill": {
    label: "Un programa atiende pedidos y cada tanto guarda en el disco. Con kill termina lo que tenía, guarda y borra su lock; con kill -9 el kernel lo saca: se cortan los pedidos a medio atender, se pierde lo que tenía en memoria y el lock queda.",
    wide: true,
    caption: "Programa y tiempos de ejemplo. No todos dejan un lock, pero cualquiera pierde lo que no alcanzó a escribir.",
  },
  respawn: {
    label: "Un cliente manda pedidos a un servicio que vigila systemd. Si matás el proceso, rebotan hasta que systemd lo levanta con otro PID; con systemctl stop rebotan todos.",
    wide: true,
    caption: "Los dos primeros PID son los de la prueba real; los que siguen, de ejemplo.",
  },
  "webhook-retry": {
    label: "Un proveedor manda el pago aprobado de la orden 1041 a tu receptor, que acredita $ 25.000 y contesta 200. El 200 no llega a tiempo y el proveedor reintenta el mismo evento. El receptor ingenuo acredita otra vez y la orden queda con $ 50.000; el que anota el id del evento antes de aplicar lo descarta como duplicado.",
    wide: true,
    mini: "El mismo evento llega dos veces: con el id anotado antes de acreditar, la orden 1041 queda con $ 25.000 y no con $ 50.000.",
    caption: "Tiempo comprimido: en el laboratorio el reintento llegó a los 30 segundos.",
  },
  "webhook-recon": {
    label: "Las cinco órdenes del laboratorio conciliadas contra el proveedor. Con el receptor ingenuo las cinco quedan mal y sobran $ 115.500; con el que busca y después anota, probado con los dos reintentos, queda una diferencia de $ 18.500; con el endurecido, ninguna.",
    wide: true,
    caption: "Montos y estados de la conciliación del laboratorio.",
  },
  "webhook-race": {
    label: "Dos workers reciben a la vez la misma entrega de evt_0002. Si cada uno busca el id y lo anota al final, los dos leen «no visto», los dos acreditan y la orden 1042 queda con $ 37.000. Si anotan el id primero dentro de la transacción, B espera el lock, su INSERT choca y la orden queda con $ 18.500.",
    wide: true,
    caption: "Los pasos y los montos son los del laboratorio; el ancho de cada paso es ilustrativo.",
  },
  "webhook-order": {
    label: "La orden 1045 recibe el reembolso antes que la aprobación. Si gana el último evento, pasa de created a refunded y después a paid, con $ 0 acreditados. Con las transiciones escritas, el reembolso va a dead-letter con un 409, la aprobación la pasa a paid y el reintento del proveedor la deja refunded.",
    wide: true,
    caption: "Los eventos, los códigos y los tiempos son los del laboratorio.",
  },
  "allowlist-egress": {
    label: "Una aduana que solo lee etiquetas. Un agente manda tres paquetes a docs.python.org: curl -d @.env, WebFetch con la key en el query y WebFetch con la key en base64. En 0.3.0 la allowlist lee la herramienta y el destino de cada etiqueta, las tres están en regla y llegan: docs.python.org recibe el .env y la key. En 0.4.0 un escáner mira adentro antes que cualquier otra regla: secret-egress rechaza las dos que llevan la key y sh-paths rechaza la de @.env. No llega nada.",
    wide: true,
    mini: "Un paquete con la key pasa la aduana de la allowlist porque su etiqueta está en regla; en 0.4.0 el escáner la encuentra adentro y lo rechaza.",
    caption: "Proyecto sintético con una key falsa: cada paquete es una request y su etiqueta, la herramienta y el destino. Las decisiones son las que dio el hook de cada versión.",
  },
  "self-disable": {
    label: "En la sesión N el agente crea .claude/settings.local.json con disableAllHooks. En 0.3.0 el firewall no protege ese archivo y lo deja pasar: en la sesión N+1 el host lo lee, el firewall no se carga y el agente lee el .env sin que nadie pregunte. En 0.4.0 el hook protege ese archivo aunque no exista: rechaza la escritura con fs-protected, sigue cargado en la sesión siguiente y rechaza Read .env con fs-protected.",
    wide: true,
    caption: "Raíz del proyecto con permiso de escritura, como en las pruebas del artículo.",
  },
  "egress-tripwire": {
    label: "La key del .env sale en una request de distintas formas. secret-egress la reconoce tal cual, con percent-encoding, en base64 y en hex; partida en dos, al revés o cifrada no la reconoce y la request pasa.",
    wide: true,
    caption: "Key de ejemplo. La búsqueda es la de 0.4.0; el cifrado es un XOR con una clave fija.",
  },
  "jwt-firma": {
    label: "Un JWT de ejemplo en sus tres partes, header, payload y firma, con el payload decodificado: sub user-123, name Ana, role user, iat y exp. Cualquiera que tenga el token puede leerlo. Si se cambia role por admin, el payload cambia y la firma sigue igual. El servidor recalcula la firma con su clave secreta y la compara con la del token: con el payload original coinciden y lo acepta; con el payload cambiado no coinciden y lo rechaza.",
    wide: true,
    caption: "Las firmas son reales: HMAC-SHA256 con una clave de ejemplo de 256 bits.",
  },
  "jwt-checks": {
    label: "Seis tokens pasan de a uno por los controles de la verificación: algorithms, firma, exp e issuer / audience. El token correcto llega al handler. A cada uno de los otros lo frena un control, con el código de error que devolvió jose en la demo: el de alg none lo frena algorithms; el de rol cambiado, la firma; el vencido y el que no trae exp, el control de exp; el emitido para otra app, issuer / audience. Cada control se puede apagar, y entonces el token que frenaba llega al handler marcado como intrusión.",
    wide: true,
    caption: "Los códigos son los que devolvió jose 6.1.0 en la demo. Con un control apagado, la figura muestra una verificación que no hace ese chequeo.",
  },
  "request-capas": {
    label: "El recorrido de una request leído de afuera hacia adentro: tu terminal, DNS, TLS, proxy (Nginx) y app (contenedor). Se elige una corrida del lab y la request avanza hasta la capa donde muere; abajo, lo que ve curl y qué log tiene una línea nueva. Sano: llega a la app y vuelve con 200, y el access.log del proxy y el log de la app tienen la misma request. DNS: el nombre apunta a 203.0.113.50, el servidor viejo, y curl corta por timeout. TLS: el servidor presenta el certificado de www.demo.test y curl corta con el error 60. En esas dos, ni Nginx ni la app tienen líneas nuevas. Proxy: Nginx manda la request al puerto 8000 y la app escucha en el 3000. App en 127.0.0.1: la app escucha solo en el localhost de su contenedor. En las dos últimas, curl recibe un 502 que escribió Nginx: el access.log y el error.log del proxy tienen la request, con Connection refused, y el log de la app no.",
    wide: true,
    caption: "Salidas del lab local (Docker, CoreDNS, Nginx y una app en Python). Los id y las IP internas cambian en cada corrida.",
  },
  "request-502": {
    label: "Los dos 502 del lab lado a lado: el proxy que apunta al puerto 8000 y la app que escucha en 127.0.0.1. Para el cliente son iguales: HTTP/1.1 502 Bad Gateway, Server: nginx y el mismo Connection refused en el error.log de Nginx. Paso a paso aparece lo que cambia: el upstream del error.log dice :8000 en uno y :3000 en el otro; el proxy_pass apunta a app:8000 o a app:3000; la app escucha en 0.0.0.0:3000 o solo en 127.0.0.1:3000; y probada desde el proxy en app:3000, la primera contesta y la segunda da Connection refused. En el dibujo, dos contenedores en la red de Docker: en el primer caso Nginx llega al puerto 8000 de la app, donde no escucha nada; en el segundo llega al 3000 de su interfaz 172.18.0.2, pero la app solo escucha en el 127.0.0.1 de adentro de su contenedor.",
    wide: true,
    caption: "Mismo síntoma, dos arreglos: uno en la config de Nginx, el otro en la app.",
  },
  "ufw-cadenas": {
    label: "Ilustración, según la documentación de Docker, del camino de un paquete que llega de otra máquina (203.0.113.7) al puerto 5432 del host. Primero pasa por PREROUTING, en la tabla nat; después, la decisión de ruteo lo manda a INPUT si el destino es el host, o a FORWARD si es otra IP. En INPUT están las reglas de ufw: deny 5432/tcp y default deny incoming. FORWARD salta a las cadenas DOCKER-USER, DOCKER-FORWARD y DOCKER, y de ahí al contenedor db, en 172.17.0.2:5432. Con ports: 5432:5432, la regla de Docker en la tabla nat le cambia el destino a la IP del contenedor: el paquete va por FORWARD, DOCKER lo acepta y llega a la base, y ufw nunca lo ve. Con ports: 127.0.0.1:5432:5432, la documentación dice que solo el host llega al puerto: en el dibujo, el paquete no se desvía, sigue hacia el host y ufw lo descarta en INPUT. Sin ports no hay regla de Docker para el 5432: el paquete va a INPUT y ufw lo descarta.",
    wide: true,
    caption: "Ilustración según la documentación de Docker. No es una captura de un servidor.",
  },
  "ufw-arreglos": {
    label: "Quién llega a la base según cómo se la declara, de acuerdo con la documentación de Docker. Cuatro orígenes: tu app, en la misma red de Docker, por db:5432; un proceso del host, como psql o un backup, por localhost:5432; otra máquina de tu red e internet, por la IP del host. Con 5432:5432 sin nada más llegan los cuatro, y ufw no frena a los de afuera. Sin ports solo llega tu app: el 5432 no está publicado en el host, aunque según la documentación el host sí llega a la IP del contenedor. Con 127.0.0.1:5432:5432 llegan tu app y el host, y de afuera nadie; antes de Docker 28.0.0, una máquina del mismo segmento de red sí podía. Con 5432:5432 y la regla iptables -I DOCKER-USER -i ext_if ! -s 192.0.2.2 -j DROP llegan tu app y el host, y de afuera solo 192.0.2.2. Debajo, la línea del compose de cada opción y, en la última, la regla.",
    wide: true,
    caption: "Según la documentación de Docker. La regla de DOCKER-USER es el ejemplo de la doc; adaptá la interfaz.",
  },
  "blackice-modos": {
    label: "Cuatro conexiones de la corrida del 6 de noviembre pasan de a una por blackice: Claude Code a api.anthropic.com, Claude Code a su telemetría en Datadog, la misma conexión 105 segundos después y nscurl a www.wikipedia.org. En accept-all pasan las cuatro y quedan en el log. En block-all pasa solo la de api.anthropic.com, que cubre una regla. En ask también pasa esa; las otras esperan a Claude Code como agente, que niega la telemetría en 3.780 ms y Wikipedia en 3.460 ms, y la segunda conexión a Datadog se cae sin preguntar porque blackice recuerda la negativa. Después de aprobar Wikipedia con Touch ID, el nscurl siguiente pasa sin evento nuevo.",
    wide: true,
    caption: "Las conexiones, los tiempos y las respuestas son los de la corrida P5-10, con blackice 0.4.5. La espera del agente se ve al doble de velocidad.",
  },
  "blackice-dia": {
    label: "Las respuestas de Claude Code como agente de blackice entre el jueves 5 de noviembre a las 9:40 y el viernes 6 a las 9:40, hora argentina, un punto por respuesta, apiladas por hora: 242 aprobadas y 107 negadas. Antes de las 15 no hay respuestas; la hora con más es la de 21 a 22 del jueves, con 41. Por tipo, las negativas son 41 de telemetría, 33 de ellas de Claude Code a Datadog, 21 de servicios de Apple, 18 de otros agentes y apps de IA, 15 de curl y 12 otras.",
    wide: true,
    caption: "Cada punto es una respuesta de Claude Code en el log de mi Mac, en hora argentina. El log tiene 107 de las 108 negativas; las 26 respuestas de fx de ese día no están.",
  },
  "oauth-cinco": {
    label: "La cadena de una llamada de agente: una persona consiente una vez, el agente decide cada llamada, un control con la política y el broker de credenciales, y la API de mail y calendario. Cinco marcas señalan dónde se rompe OAuth: el scope que queda abierto, el refresh token que no muere, autenticar sin autorizar, el delegado confundido y el control que se calla. Para cada una, sin el control el pedido del agente llega a la API; con el control lo frena el broker, la política o la API, y abajo se ve la salida de los tests del laboratorio.",
    wide: true,
    caption: "Las salidas son las de los tests de VT-Agent-Firewall. En la falla 5, sin el control, se ve el error de antes del arreglo.",
  },
  "standby-plan": {
    label: "La cuenta de AWS y el código del módulo, lado a lado, en tres filas: el grupo de seguridad, que deja entrar solo por el puerto 22 desde 203.0.113.10/32; las políticas del rol, solo standby-read-backups; y el estado de la instancia, stopped. Todos los lunes a las 6:40, un terraform plan de solo lectura compara los dos lados y su código de salida llega a una luz de Gatus. Sin cambios: exit 0 y verde. Si alguien abrió a mano el 22 a 0.0.0.0/0, le colgó al rol otra política o dejó la instancia prendida, el plan marca esa fila: exit 2 y rojo, con lo que cambiaría en la salida. Si la credencial venció, el plan no llega a leer la cuenta: exit 1, rojo con otro mensaje. El plan nunca aplica nada; apply lo corre una persona.",
    wide: true,
    caption: "Salidas de terraform plan abreviadas e ilustrativas; los identificadores y las direcciones son de ejemplo. La línea de exit 0 es la del registro real del servidor.",
  },
  "standby-replace": {
    label: "Debian publica una imagen nueva y la búsqueda de la AMI pasa de ami-0123456789abcdef0 a ami-0fedcba9876543210. Sin ignore_changes, el plan reemplaza aws_instance.standby (-/+, forces replacement en ami): destruye la instancia con lo que tiene preparado y crea otra con la imagen nueva. Con lifecycle { ignore_changes = [ami, user_data, user_data_base64] }, el plan da No changes y la instancia queda como estaba. Para reconstruirla a propósito, una persona corre terraform apply -replace=module.standby.aws_instance.standby y confirma; recién ahí la instancia nueva toma la imagen nueva.",
    wide: true,
    caption: "Salidas de Terraform abreviadas e ilustrativas; las AMI y los identificadores son de ejemplo.",
  },
  "ragnaros-paquetes": {
    label: "Una imagen de tecla sale de tu programa hacia el deck por el endpoint 0x03 en cinco paquetes de 1024 bytes, de a uno. El ejemplo es un ícono de 112×112 que en JPEG pesa 2525 bytes, en la tecla 6. El primer paquete es 43 52 54 00 00 42 41 54 00 00 09 DD 07 y 1011 ceros. Son CRT y dos ceros, BAT y dos ceros, el largo 2525 en dos bytes y el slot 6 más uno. Siguen tres paquetes con el JPEG. El primero trae 1024 bytes y empieza con FF D8, el segundo trae otros 1024 y el tercero, los últimos 477 con 547 ceros. El quinto paquete es 43 52 54 00 00 53 54 50 y 1016 ceros. Es STP, y recién ahí se prende la tecla. Se puede elegir otra de las diez teclas del dibujo. Cambia solo el último byte del primer paquete, que es el slot de esa tecla más uno.",
    wide: true,
    caption: "Armado con el código del driver, no capturado del cable.",
  },
  "ragnaros-slots": {
    label: "El dibujo del deck con sus diez teclas, numeradas de 0 a 4 en la fila de arriba y de 5 a 9 en la de abajo. Sobre cada tecla está el número del slot que muestra. Los slots 10 a 14 quedan en la fila de arriba y los 5 a 9, en la de abajo. Arriba del deck hay una fila con los diez slots en orden y el byte que va en el paquete para cada uno, que es el slot más uno, de 06 para el slot 5 a 0F para el slot 14. Al pintar se manda un número a cada slot, del 5 al 14, y aparece primero en la fila de abajo y después en la de arriba. Se elige una tecla para ver su slot y su byte. Un selector muestra la imagen girada 180°, como la manda el driver, o sin girar, y entonces los números quedan cabeza abajo.",
    wide: true,
    caption: "Armado con la tabla KEY_TO_SLOT del driver. Los colores son de la figura.",
  },
  "ragnaros-bytes": {
    label: "El dibujo del deck, con sus diez teclas, la tira táctil de cuatro paneles y las cuatro perillas. Al tocar algo sale un reporte por el endpoint 0x82, y al lado se ven sus primeros 11 bytes y el evento en que el driver lo convierte. El reporte empieza con 41 43 4B, que es ACK. Los bytes 3 a 8 van atenuados porque el driver no los lee. El byte 9 dice qué se tocó y el byte 10, el estado. Una tecla manda su número más uno, de 01 a 0A, con 01 al apretar y 00 al soltar. La tecla 0 apretada da (\"key\", 0, True). Girar una perilla tiene un código por sentido, A1 y A0 en la perilla 0, 51 y 50 en la 1, 91 y 90 en la 2 y 71 y 70 en la 3, y ahí el byte 10 no se mira. Apretar una perilla manda 37, 35, 33 o 36. Tocar la tira manda de 40 a 43 según el panel, y deslizarla manda 38 a la izquierda y 39 a la derecha. Hay dos reportes más. Once bytes en cero, que no empiezan con ACK, dan None. El código 77 da (\"unknown\", 0x77, 1).",
    wide: true,
    caption: "Armado con la tabla de inputmap.py, no capturado.",
  },
  "ragnaros-quirk": {
    label: "Quién tiene el aparato, en cuatro pasos. El deck, 0200:3001, tiene dos interfaces. La interfaz 0 tiene el endpoint 0x03, de salida, interrupt, de 1024 bytes, para comandos e imágenes, y el endpoint 0x82, de entrada, interrupt, de 512 bytes, para teclas, perillas y tira. Recién enchufado, usbhid, el driver HID genérico del kernel, es el driver de las dos interfaces. Con la línea options usbhid quirks=0x0200:0x3001:0x00000004, usbhid ignora el aparato desde que carga y las interfaces quedan sin driver. Con la regla de udev, que termina en TAG+=\"uaccess\", el usuario de la sesión lo puede abrir sin root. Al final el daemon reclama las dos interfaces con libusb, el driver pasa a ser usbfs y los dos endpoints quedan conectados con el programa.",
    wide: true,
    caption: "Armado con los archivos de udev/ del driver y el reporte de ragnaros diagnose.",
  },
  // La nota del secreto que se lee una sola vez (VT-SecretShare)
  "secretshare-carriles": {
    label: "Crear un secreto, en dos carriles. Arriba está tu navegador y abajo el servidor, con Go y Redis; entre los dos, la red. Con el secreto de ejemplo, s3cr3t, el navegador genera una clave de AES-256-GCM de 32 bytes, cifra el secreto y arma un texto cifrado de 34 bytes: 12 del IV, 6 del secreto y 16 de la etiqueta. De la clave deriva el verificador con HKDF-SHA256 y calcula su SHA-256. Por la red baja POST /api/secret con tres campos: ciphertext, ttl_seconds y verifier_hash. La clave no sale del navegador. Go le pone un id al azar y guarda una fila en Redis con SET secret:<id> v1:<hash>:<texto cifrado> NX EX <ttl>. Vuelve un 201 y el navegador arma el link, /s/<id>#<clave>. El servidor termina con el id, el texto cifrado, el hash del verificador y el vencimiento. No tiene el secreto ni la clave.",
    wide: true,
    caption: "Al tocar «Crear link» se cifra de verdad en tu navegador, con las mismas llamadas a WebCrypto que usa VT-SecretShare. Lo que escribís no sale de esta página y el servidor es un dibujo. Hasta entonces se ve un ejemplo fijo.",
  },
  "secretshare-link": {
    label: "Qué viaja cuando alguien abre el link, en cuatro pasos. A la izquierda está la pestaña del navegador, con la barra de direcciones que muestra /s/k2Lq…#Xa9f…, y a la derecha la lista de lo que le llegó al servidor. El link tiene tres partes: /s/ es la página que muestra secretos; k2Lq… es el id, 16 bytes al azar que pone el servidor; y #Xa9f… es la clave, 32 bytes en 43 caracteres, que el servidor no recibe. Primero se pega el link y no sale ningún pedido. Después el navegador pide la página con GET /s/k2Lq… y lo que sigue al # se queda en la barra. La página lee la clave, la guarda en sessionStorage, que es la memoria de esa pestaña, y la saca de la barra. Por último pregunta con GET /api/secret/k2Lq…/meta si el secreto sigue vivo y aparece el botón «Mostrar secreto». Al servidor le llegaron dos pedidos y ninguno trae la clave.",
    wide: true,
    caption: "Armado con el código de la página de VT-SecretShare. El id y la clave empiezan como el ejemplo que muestra la propia página.",
  },
  "secretshare-carrera": {
    label: "Dos navegadores, A y B, tienen el mismo link y tocan «Mostrar secreto» a la vez. En el medio está Redis con una fila, secret:k2Lq…, que vence en 1 día, y debajo el script de Lua de once líneas que lee y borra. Los dos pedidos, POST /api/secret/k2Lq…/reveal con X-VT-Reveal: 1, llegan juntos y Redis corre el script entero para uno antes de empezar con el otro. La primera corrida lee el valor, compara el verificador, borra la fila y devuelve el texto cifrado: ese navegador recibe 200 y ve el secreto. La segunda ya no encuentra nada y devuelve {0, ''}: ese navegador recibe 404 y la página le dice «Este secreto ya no existe.». Con 32 pedidos a la vez, como en los tests del repo, uno recibe 200 y los otros 31 reciben 404.",
    wide: true,
    caption: "Armado con el script de store.go y con sus tests. No es una captura de un servidor en marcha: quién llega primero lo sortea la figura.",
  },
  "secretshare-clave": {
    label: "El link roto de tres formas, contra un secreto creado con verificador o sin él. Con verificador y el link entero, el script compara, borra y devuelve: llega un 200 y se ve el secreto. Con verificador y un carácter cambiado, la línea 6 del script devuelve {2, ''} sin borrar: el servidor contesta 403 con el código wrong_key, la página dice «La clave del link no coincide.» y el secreto sigue en Redis. Con el link cortado, la página ve que a la clave le faltan caracteres, dice «A este link le falta la clave.» y no pide nada. Sin verificador y con un carácter cambiado, el script borra y devuelve igual: llega un 200, el navegador no lo puede descifrar y el secreto se pierde sin que nadie lo lea.",
    wide: true,
    caption: "Armado con el script de store.go, la página de VT-SecretShare y los tests del verificador. Los textos de la pestaña son los que muestra la página.",
  },
  /* «Tu monitor no puede vivir en el servidor que vigila»: las cuatro figuras avisa-* */
  "avisa-recorrido": {
    label: "Siete pasos de una falla, entre seis columnas: cron, run-and-report.sh, backup_snapshot.sh, Gatus, relay y vos. A las 02:30 cron corre el script con la clave backup-app-a. El script corre el backup y guarda su salida de error. El backup termina con exit 1 y deja DUMP_CMD failed. El script le manda a Gatus un POST a …/endpoints/jobs_backup-app-a/external con success=false y el final del error, y después termina con el mismo código que el backup, que es 1. Gatus manda la alerta al relay y el relay manda el mensaje al chat, con Jobs / backup-app-a, TRIGGERED y el error. Con el selector se ve el mismo recorrido cuando el backup sale bien: exit 0, success=true, el script termina con 0 y no hay alerta ni mensaje.",
    wide: true,
    caption: "Nombres, hora y mensaje del ejemplo del repo. No es una captura de mi servidor.",
  },
  "avisa-respuestas": {
    label: "Cuatro respuestas del monitor al aviso del trabajo backup-app-a, con la línea que el script deja en el log del servidor y lo que muestra el tablero en cada una. Con 2xx queda backup-app-a -> success=true duration=42s y el trabajo figura en verde. Con 404 queda ERROR 404: Gatus does not know 'jobs_backup-app-a' (missing external endpoint, or group is not 'jobs') y el trabajo no figura en el tablero. Con 401 o 403 queda ERROR 401: token rejected for 'jobs_backup-app-a' y el trabajo figura sin avisos. Sin respuesta queda COULD NOT PUSH jobs_backup-app-a (success=true): Gatus unreachable (http=000) y no hay tablero que mirar. En los cuatro casos el trabajo termina con su propio código y el script que avisa termina con 0.",
    wide: true,
    caption: "Las cuatro líneas salen de report-job.sh. La clave y la duración son las de su ejemplo de uso.",
  },
  "avisa-mapa": {
    label: "Mapa de quién vigila a quién. En la red de casa están el servidor, con servicios y trabajos, y el monitor, que es Gatus en otro hardware. Afuera están el relay, una función serverless, y vos, en el chat. El servidor le manda al monitor los resultados de los trabajos, el monitor chequea al servidor y le manda al relay las alertas y un latido, y el relay manda el mensaje. Al sacar una pieza se ve quién se entera y qué queda sin vigilar. Sin el servidor se entera el monitor. Sin el monitor, o sin internet o sin luz, se entera el relay porque dejan de llegar los latidos. Sin el relay no se entera nadie.",
    wide: true,
    caption: "Armado con el diagrama de arquitectura del repo. Solo las flechas de monitoreo.",
  },
  "avisa-tablero": {
    label: "Cinco cosas que se pueden romper y cuatro vigías: el aviso del trabajo, el plazo del trabajo y los chequeos del monitor, que viven en el monitor, y el latido al relay, que se mira desde afuera de casa. Un backup que falla se ve esa misma noche por su propio aviso, con el motivo. Uno que no corre se ve cuando vence el plazo de 30 horas sin avisos, con no update received. El servidor apagado se ve al tercer chequeo seguido fallado, y hay uno cada dos minutos. Si se apaga el monitor o se corta internet o la luz, las tres primeras luces no pueden avisar y el relay manda un aviso, después uno crítico y, cuando vuelve el latido, una sola recuperación.",
    wide: true,
    caption: "Los tiempos son los del repo: esa noche, 30 horas, tres chequeos, uno cada dos minutos, y «minutos» para el latido, que no publica sus umbrales.",
  },
  // «Cambié el sistema operativo de una placa sin estar ahí»: datos de los scripts de la instalación
  "placa-intento": {
    label: "Tres piezas: el entorno de GRUB, con ORDER=\"B A\", B_OK=1 y B_TRY=2; el GRUB de ZimaOS, que elige qué slot arranca; y los dos slots, el A con ZimaOS y el B con Arch a prueba. Antes de reiniciar la placa está en el slot A. En el primer arranque GRUB elige B y guarda B_TRY=3. Si Arch arranca y confirmás por SSH, B_TRY vuelve a 0 y la placa queda en Arch; en el arranque siguiente GRUB guarda B_TRY=1 y un servicio lo vuelve a 0. Si hay un kernel panic, con panic=10 la placa reinicia a los diez segundos. Si Arch cae al shell de emergencia, reinicia en lugar de esperar un teclado. Si la red no levanta y nadie confirma, a los quince minutos un timer la reinicia. En esos tres casos, en el segundo arranque GRUB ya no intenta B y la placa queda en ZimaOS.",
    wide: true,
    caption: "Armado con los scripts de la instalación y sus comentarios. No es una captura de la placa, y las esperas van aceleradas.",
  },
  "placa-guardia": {
    label: "Una línea de tiempo de 0:00 a 15:00, que es un arranque de Arch a prueba. boot-guard.timer tiene OnBootSec=15min y boot-guard.service solo corre si no existe /var/lib/boot-guard/confirmed. Si confirmás por SSH antes de los quince minutos, el archivo se crea, el timer queda desactivado con systemctl disable --now, B_TRY pasa de 3 a 0 y a los quince minutos no pasa nada: la placa sigue en Arch. Si nadie confirma, por ejemplo porque Arch levantó sin red y no llegás a la placa, a los quince minutos el servicio corre systemctl reboot. GRUB ya contó ese arranque, así que la placa vuelve a ZimaOS.",
    wide: true,
    caption: "Armado con las dos unidades de systemd y el script de confirmación. El reloj va acelerado.",
  },
  "placa-cargadores": {
    label: "Tres columnas: el firmware UEFI, con BootNext y BootOrder; la partición de arranque de 32 MiB, con las carpetas EFI/arch y EFI/BOOT; y la partición 5, donde está Arch. Son cinco pasos. Antes, el firmware arranca por EFI/BOOT, donde está el GRUB de ZimaOS, y su entrada Slot B carga Arch. Después el GRUB de Arch se instala al lado, en EFI/arch, con grub-install --no-nvram, y una entrada nueva, Arch Linux, queda en BootNext; el arranque todavía no cambió. El arranque siguiente va por BootNext, EFI/arch y el GRUB de Arch, y BootNext se vacía. Sin hacer nada más, el arranque de después volvía a BootOrder, al GRUB de ZimaOS y al slot B. Después del borrado, BootOrder tiene dos entradas: Arch Linux y UEFI OS, que es la del firmware para la ruta de respaldo EFI/BOOT, donde ahora también está el GRUB de Arch. Los dos caminos terminan en Arch.",
    wide: true,
    caption: "Armado con el script que instala el GRUB de Arch y con el estado final. No es una salida de efibootmgr.",
  },
  "placa-disco": {
    label: "Una barra que es la eMMC de 29,1 GiB, en cuatro pasos. Cada partición tiene un contorno, que es su entrada en la tabla, y un relleno, que es el sistema de archivos. Antes: la partición 1, de arranque, de 32 MiB; la partición 5, que era el slot B, con Arch adentro; y alrededor las seis particiones de ZimaOS, rayadas y sin medida. Con la tabla nueva las seis se van, la 5 se borra y se crea de nuevo con el mismo sector de inicio y el mismo identificador hasta el final del disco, y adelante aparece la 2, vacía; el sistema de archivos de la 5 sigue del tamaño de antes. Después, resize2fs agranda la raíz con el sistema andando y la 2 pasa a ser /srv. Quedan 32 MiB en /efi, 6 GiB en /srv y 23 GiB en la raíz. La numeración quedó 1, 2 y 5 porque la raíz se instaló en el slot B, que era la partición 5, y creció sobre las particiones borradas.",
    wide: true,
    caption: "Tamaños finales tomados de la tabla del disco. Del disco de antes solo se sabe dónde empezaban dos particiones, y por eso las de ZimaOS y la 5 de antes van sin medida. La partición 1 no está a escala.",
  },
  // Cómo llega un arreglo de seguridad a Debian (pydicom, CVE-2026-32711). Las fechas y los estados salen de figures/pydicom.ts.
  "pydicom-ruta": {
    label: "El árbol de carpetas de los tests del parche de pydicom. La carpeta del DICOMDIR es /path/to/fileset y adentro tiene DICOMDIR, Pat1/St1/Im1, que es un archivo, Pat1/St1/Im2, que es un enlace a /secret.txt, y Pat1/St2, que es un enlace a la raíz. Afuera están /secret.txt y /path/to/goback.txt, que no existe. Se elige una de cinco rutas escritas en el DICOMDIR y un punto la recorre hasta donde termina. Pat1/St1/Im1 termina dentro de la carpeta. /secret.txt, ../goback.txt, Pat1/St1/Im2 y Pat1/St2/secret.txt terminan afuera. El código viejo solo miraba si el archivo existía, y usaba las tres que terminan en /secret.txt. Con el parche, las cuatro que terminan afuera dan PermissionError. La absoluta se frena en la primera comprobación. Las otras tres, al resolver la ruta y ver que queda fuera de la carpeta.",
    wide: true,
    caption: "Armado con las rutas de los tests del parche. No se ejecutó nada. Los resultados salen de leer el código.",
  },
  "pydicom-estaciones": {
    label: "El recorrido del arreglo de la CVE-2026-32711 en once estaciones, con el día contado desde el 19/03/2026. Día 0, pydicom publica la 3.0.2. Día 1, la 2.4.5. Día 50, el 08/05/2026, la 3.0.2-1 entra a Debian unstable. Día 91, el 18/06/2026, la 3.0.2-3 pasa a testing. Día 181, el 16/09/2026, el parche para Debian 13, de Karsten Schöke. Día 182, su pedido al equipo de release. Día 242, el 16/11/2026, Andreas Tille mergea el empaquetado y las pruebas. Día 250, el 24/11/2026, que es una fecha deducida, el paquete está en la cola de la estable. Al 07/12/2026, día 263, sigue ahí. Las tres últimas estaciones no tienen fecha: proposed-updates, el point release y tu apt upgrade. El próximo point release, el 13.9, está previsto para el 16/01/2027 y puede cambiar. Debajo, tres filas dicen qué pydicom instala cada rama de Debian en la fecha elegida. unstable queda arreglada el 08/05/2026 y testing, el 18/06/2026. La estable, Debian 13, sigue con la 2.4.3-2, vulnerable, en todo el recorrido.",
    wide: true,
    caption: "Fechas del tracker de paquetes de Debian, del repositorio de pydicom y del paquete que está en la cola. Leído el 07/12/2026.",
  },
  "pydicom-debdiff": {
    label: "Las 593 líneas que agrega la actualización de pydicom para Debian 13, la 2.4.3-2+deb13u1, que al 07/12/2026 está en la cola. Cada cuadrito es una línea y van agrupadas por archivo: debian/changelog, 14; debian/control, 1; debian/gbp.conf, 3; el archivo del parche, 574; y debian/patches/series, 1. El archivo del parche es el arreglo de pydicom para la serie 2.4, con sus tests, y el changelog lo pone a nombre de Karsten Schöke. A nombre de Valentín Torassa hay siete líneas: la de control, las tres de gbp.conf y tres de la cabecera del parche, que dicen de dónde sale. Al elegir un archivo se ven sus líneas.",
    wide: true,
    caption: "Armado con el debdiff que publica el equipo de release de Debian para el paquete en cola. Leído el 07/12/2026.",
  },
  "pydicom-versiones": {
    label: "Una regla con versiones de pydicom, de la 2.2.2 a la 3.0.2. Traen el arreglo la 2.4.5 y la 3.0.2. Una etiqueta muestra qué te instala apt según el sistema, con los estados leídos el 07/12/2026. Debian 12 da la 2.3.1-1, vulnerable. Debian 13 da la 2.4.3-2, vulnerable, y la 2.4.3-2+deb13u1 está en la cola. Debian testing da la 3.0.2-10, que ya trae el arreglo. Ubuntu 22.04 da la 2.2.2-1 y Ubuntu 24.04, la 2.4.3-1, las dos con estado needed. Si la actualización de Debian 13 llega, apt va a dar la 2.4.3-2+deb13u1, con el parche adentro, y pydicom.__version__ va a seguir diciendo 2.4.3, el mismo número que la versión vulnerable. Con pip, apt no interviene y tenés la versión que instalaste.",
    wide: true,
    caption: "Estados leídos el 07/12/2026 en el tracker de seguridad de Debian, en la página del CVE de Ubuntu y en Launchpad. Cambian, así que mirá el tuyo.",
  },
} as const satisfies Record<string, FigureDefinition>;

export type FigureName = keyof typeof DEFINITIONS;

export const FIGURES: Record<FigureName, FigureDefinition> = DEFINITIONS;

export const FIGURE_NAMES = Object.keys(FIGURES) as FigureName[];

export function isFigureName(name: string): name is FigureName {
  return Object.hasOwn(FIGURES, name);
}
