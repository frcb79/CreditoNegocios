/** Synthetic full PM intake. Keep commercial/formalization tests focused on their gates. */
let sequence = 0;
export function validCompanyIntake() {
  return {
    type: "persona_moral",
    businessName: "Empresa QA",
    rfc: "QAT900101" + String(++sequence).padStart(3,"0"),
    firstName: "Contacto",
    lastName: "Sintético",
    email: "contacto@example.test",
    phone: "5512345678",
    industry: "Comercio",
    yearsInBusiness: 3,
    street: "Calle QA",
    number: "1",
    postalCode: "02810",
    ingresoMensualPromedio: "100000",
    buroEmpresa: "no-disponible",
    buroAccionistaPrincipal: "no-disponible",
    atrasosDeudas: "no",
    creditosVigentes: "si",
    garantia: "sin-garantia",
    avalObligadoSolidario: "no",
    participacionVentasGobierno: "0",
    ventasTerminalBancaria: "no",
    satCiec: "si",
    estadosFinancieros: "no",
    opinionCumplimiento: "no-disponible",
    legalRepresentative: {
      name: "Representante QA", rfc: "PECL900101ABC", curp: "PECL900101HDFRRN09",
      street: "Calle QA", number: "1", postalCode: "02810",
    },
    profilingData: { intakeShareholder: {
      name: "Accionista QA", rfc: "PECL900101ABC", curp: "PECL900101HDFRRN09", percentage: "100",
    } },
  };
}
