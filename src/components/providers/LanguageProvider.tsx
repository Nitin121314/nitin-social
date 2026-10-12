"use client";

import React, { createContext, useContext, useState, ReactNode } from "react";

export const LANGUAGES = [
  "English", "Spanish", "French", "German", "Italian", "Portuguese", "Dutch", "Russian",
  "Chinese (Simplified)", "Chinese (Traditional)", "Japanese", "Korean", "Arabic", "Hindi", "Bengali", "Urdu",
  "Turkish", "Vietnamese", "Thai", "Indonesian", "Malay", "Filipino", "Swahili", "Amharic",
  "Yoruba", "Igbo", "Hausa", "Zulu", "Afrikaans", "Polish", "Ukrainian", "Romanian",
  "Greek", "Czech", "Swedish", "Hungarian", "Serbian", "Croatian", "Bulgarian", "Danish",
  "Finnish", "Slovak", "Norwegian", "Hebrew", "Persian", "Tamil", "Telugu", "Marathi"
];

// Simple dictionary for Auth flows (fallback to English)
const dictionaries: Record<string, Record<string, string>> = {
  English: {
    "select_language": "Select Your Language",
    "login_to_nitin": "Log in to Nitin",
    "username_email_mobile": "Username, Email, or Mobile Number",
    "password": "Password",
    "forgot_password": "forgotten password",
    "login": "Login",
    "incorrect_password": "Incorrect password. Try again",
    "create_account_prompt": "Please create your account",
    "dont_have_account": "Don't have an account?",
    "create_new_account": "Create new account",
    "find_your_account": "Find your account",
    "continue": "Continue",
    "create_new_password": "Create a new password",
    "skip": "Skip",
    "logout_other_devices": "Log out of other devices (choose this if someone else used your account)",
    "what_is_mobile": "What is your mobile number?",
    "next": "Next",
    "create_password": "Create a password",
    "remember_login": "Remember Login info",
    "what_is_birthday": "What's your birthday?",
    "set_data": "Set data",
    "what_is_name": "What's your name?",
    "full_name": "Full Name",
    "create_username": "Create a username",
    "change_username": "Change username",
    "terms": "Terms and policies",
    "i_agree": "I agree",
    "allow_device": "Allow app to access your device?",
    "add_photo": "Add a profile photo that shows your vibe",
    "allow": "Allow",
    "dont_allow": "Don't allow"
  },
  Spanish: {
    "select_language": "Seleccione su idioma",
    "login_to_nitin": "Iniciar sesión",
    "username_email_mobile": "Usuario, Correo o Móvil",
    "password": "Contraseña",
    "forgot_password": "contraseña olvidada",
    "login": "Iniciar sesión",
    "incorrect_password": "Contraseña incorrecta. Inténtalo de nuevo",
    "create_account_prompt": "Por favor crea tu cuenta",
    "dont_have_account": "ßNo tienes una cuenta?",
    "create_new_account": "Crear nueva cuenta",
    "find_your_account": "Encuentra tu cuenta",
    "continue": "Continuar",
    "create_new_password": "Crear una nueva contraseña",
    "skip": "Saltar",
    "logout_other_devices": "Cerrar sesión en otros dispositivos",
    "what_is_mobile": "¿Cuál es tu número de móvil?",
    "next": "Siguiente",
    "create_password": "Crear una contraseña",
    "remember_login": "Recordar información de inicio",
    "what_is_birthday": "ïCuál es tu fecha de nacimiento?",
    "set_data": "Establecer datos",
    "what_is_name": "ßCuál es te nombre?",
    "full_name": "Nombre completo",
    "create_username": "Crear un nombre de usuario",
    "change_username": "Cambiar usuario",
    "terms": "Términos y políticas",
    "i_agree": "Acepto",
    "allow_device": "ßPermitir que la aplicación acceda a tu dispositivo?",
    "add_photo": "Añadir foto de perfil",
    "allow": "Permitir",
    "dont_allow": "No permitir"
  }
};

type LanguageContextType = {
  language: string;
  setLanguage: (lang: string) => void;
  t: (key: string) => string;
};

const LanguageContext = createContext<LanguageContextType>({
  language: "English",
  setLanguage: () => {},
  t: (key) => key,
});

export const LanguageProvider = ({ children }: { children: ReactNode }) => {
  const [language, setLanguage] = useState("English");

  const t = (key: string) => {
    const dict = dictionaries[language] || dictionaries["English"];
    return dict[key] || dictionaries["English"][key] || key;
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => useContext(LanguageContext);
