// Readiness is an offline configuration check, never evidence of live acceptance.
export function providerConfiguration(env=process.env){
 const stripeKey=typeof env.TERRATEC_STRIPE_TEST_KEY==='string'&&/^(sk|rk)_test_[a-zA-Z0-9]+$/.test(env.TERRATEC_STRIPE_TEST_KEY);
 const openaiKey=typeof env.TERRATEC_OPENAI_API_KEY==='string'&&Boolean(env.TERRATEC_OPENAI_API_KEY.trim());
 const openaiModel=typeof env.TERRATEC_OPENAI_MODEL==='string'&&/^[a-zA-Z0-9._:-]{1,100}$/.test(env.TERRATEC_OPENAI_MODEL);
 return {format:'terratec-provider-configuration',version:1,networkRequestsMade:false,providers:{
   billing:{provider:'stripe-sandbox',credentialsConfigured:stripeKey,status:stripeKey?'configured-not-verified':'configuration-required',requiredEnvironment:['TERRATEC_STRIPE_TEST_KEY'],accountAndCustomerMappingRequired:true,liveAcceptanceVerified:false},
   assistedDesign:{provider:'openai-responses',credentialsConfigured:openaiKey,modelConfigured:openaiModel,status:openaiKey&&openaiModel?'configured-not-verified':'configuration-required',requiredEnvironment:['TERRATEC_OPENAI_API_KEY','TERRATEC_OPENAI_MODEL'],liveAcceptanceVerified:false}
 }};
}
