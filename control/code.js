////////////////////////////////////////////
// Initialize the custom control
WebCC.start(
    // callback function; occurs when the connection is done or failed. 
    // "result" is a boolean defining if the connection was successfull or not.
    function (result) {
        if (result) {
            console.log('connected successfully');
            //Set current values
            //setProperty({ key: 'emailToDataBaseError', value: WebCC.Properties.emailToDataBaseError });
            // Subscribe for value changes
            // WebCC.onPropertyChanged.subscribe(setProperty);
        }
        else {
            console.log('connection failed');
        }
    },
    // contract (see also manifest.json)
    {
        // Methods
        methods: {
            EnviaEmail: async function (tagName, dateTime, group, msg, alarmText) {

                // Array de objeto usuário, que conterá nome, email e grupo de cada usuário cadastrado referente ao grupo informado
                let emails = '';

                const response = await fetch(`http://localhost:3000/pessoas`);
                const pessoas = await response.json();
                pessoas.forEach(pessoa => {
                    if(group === pessoa.grupo){
                        emails = `${emails} ${pessoa.email},`
                    }                    
                });

                if(emails.endsWith(',')){
                    emails = emails.slice(0, -1);
                };


                //Coleta dados de Configuração do envio de emails
                const resConfig = await fetch(`http://localhost:3000/smtp-config`);
                const config = await resConfig.json();

                const hostMail = config[0].cnfHost;
                const portMail = config[0].cnfPort;
                const userMail = config[0].cnfEmail;
                const passwordMail = config[0].cnfPassword;
                const serviceMail = config[0].cnfService;
   
                // Chamada da API para envio de dados do Front-End para o Back-End
                await fetch('http://localhost:3000/submit-mail', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({tagName, dateTime, group, msg, alarmText, emails, hostMail, portMail, userMail, passwordMail, serviceMail})
                })
                .then(response => response.json())
                .then(data => {
                    return data.message;
                })
                .catch(error => {
                    console.error('Erro:', error);
                    return error;
                });
                
            }
        },
        // Events
        //      events: ['ZoneChanged'],

        // Properties
        properties: {

        }
    },
    // placeholder to include additional Unified dependencies (not used in this project)
    [],
    // connection timeout
    10000
);












