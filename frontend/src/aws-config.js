const awsConfig = {
  Auth: {
    Cognito: {
      userPoolId:       import.meta.env.VITE_USER_POOL_ID,
      userPoolClientId: import.meta.env.VITE_USER_POOL_CLIENT_ID,
      loginWith: { email: true },
      signUpVerificationMethod: "code",   // email OTP verification
      userAttributes: {
        email: { required: true },
      },
    },
  },
};

export default awsConfig;
