import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { translations } from "../i18n/translations";

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
    const [language, setLanguage] = useState(
        () => window.localStorage.getItem("ethiomarket_language") || "en"
    );

    useEffect(() => {
        window.localStorage.setItem("ethiomarket_language", language);
        document.documentElement.lang = language === "am" ? "am" : "en";
        document.documentElement.dir = "ltr";
    }, [language]);

    const value = useMemo(() => ({
        language,
        changeLanguage: async (nextLanguage) => {
            if (!translations[nextLanguage]) return { error: new Error("Unsupported language") };
            setLanguage(nextLanguage);
            return { error: null };
        },
        t: (key) => translations[language]?.[key] || translations.en[key] || key,
    }), [language]);

    return (
        <LanguageContext.Provider value={value}>
            {children}
        </LanguageContext.Provider>
    );
}

export default function useLanguage() {
    return useContext(LanguageContext);
}
