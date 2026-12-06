import type { IngredientUnitDTO } from "@monsieurtis/linlin-interfaces/dto/ingredient.dto";

const plural = (count: number, one: string, many: string) =>
    `${count} ${count === 1 ? one : many}`;

export const en = {
    language: {
        label: "Language",
        /** Each language is named in itself. */
        english: "English",
        french: "Français",
    },
    common: {
        cancel: "Cancel",
        close: "Close",
        tryAgain: "Try again",
        backToIndex: "Back to the index",
        public: "Public",
        private: "Private",
        other: "Other",
    },
    layout: {
        newSetup: "New setup",
        tags: "Tags",
        prep: "Prep",
        footer: "Cooking is generous",
    },
    user: {
        signIn: "Sign in",
        account: "Account",
        signOut: "Log out",
    },
    auth: {
        failed: "Sign-in failed, please try again",
        couldNotSignIn: "Could not sign you in",
        signingIn: "Signing you in…",
    },
    units: {
        g: "g",
        kg: "kg",
        ml: "ml",
        cl: "cl",
        l: "l",
        tsp: "tsp",
        tbsp: "tbsp",
        cup: "cup",
        pinch: "pinch",
        piece: "piece",
        clove: "clove",
        slice: "slice",
        bunch: "bunch",
        sprig: "sprig",
        can: "can",
    } satisfies Record<IngredientUnitDTO, string>,
    meta: {
        cookingDuration: "Cooking duration",
        heatingDuration: "Heating duration",
        serves: "Serves",
        servesCount: (count: number) => `serves ${count}`,
        components: "Components",
        componentCount: (count: number) =>
            plural(count, "component", "components"),
    },
    setups: {
        count: (count: number) => plural(count, "setup", "setups"),
        nothingMatches: "Nothing matches",
        emptySignedIn: "Loosen the filters, or add a new setup.",
        emptySignedOut:
            "Loosen the filters, or sign in to see your private setups.",
    },
    filters: {
        label: "Filters",
        search: "Search setups",
        scopeLabel: "Setup scope",
        scopeChip: "Type",
        scopeAll: "All",
        scopeRoot: "Roots",
        scopeNested: "Components",
        matchLabel: "Tag matching",
        anyTag: "Any tag",
        anyTagTitle: "Has any selected tag",
        allTags: "All tags",
        allTagsTitle: "Has every selected tag",
        clear: "Clear",
        selectedCount: (count: number) => `${count} selected`,
    },
    views: {
        label: "Views",
        all: "All setups",
        delete: (name: string) => `Delete view ${name}`,
        saveAsView: "Save as view",
        namePlaceholder: "Name this view",
        nameLabel: "View name",
        save: "Save view",
        saved: (name: string) => `View “${name}” saved`,
    },
    card: {
        root: "Root",
        rootTitle: "A dish of its own",
    },
    rootToggle: {
        label: "Dish of its own",
        dish: "Dish",
        component: "Component",
        dishTitle: "A dish of its own: listed under Roots",
        componentTitle: "A component, made to go into other setups",
    },
    visibility: {
        privateTagTitle: "Only you can see this setup",
        publicTitle: "Anyone can read it, even signed out",
        privateTitle: "Only you can see it",
        nowPublic: (label: string) => `${label} is now public`,
        nowPrivate: (label: string) => `${label} is now private`,
    },
    publishDialog: {
        title: "A public setup needs public sub-setups",
        description:
            "Everything a public setup is made with must be public too.",
        ownList: "These sub-setups of yours are private:",
        foreign: (count: number) =>
            `${
                count === 1
                    ? "One private sub-setup belongs to someone else"
                    : `${count} private sub-setups belong to someone else`
            }, so this setup can’t be made public. Remove ${
                count === 1 ? "it" : "them"
            } from the write-up first.`,
        publishAll: "Make all children public",
    },
    detail: {
        rootSetup: "Root setup",
        edit: "Edit",
        noMethod: "No method written down yet.",
        ingredients: "Ingredients",
        usedIn: "Used in",
        with: "With",
        sourceFrom: (host: string) => `From ${host}`,
        delete: "Delete",
        deleteTitle: (label: string) => `Delete “${label}”?`,
        deleteDescription:
            "The setup, its photos and its write-up go away for good.",
        deleteUsedIn: (labels: string) =>
            `It is also taken out of the setups that use it: ${labels}.`,
        deleted: (label: string) => `“${label}” deleted`,
    },
    gallery: {
        title: "Photos",
        add: "Add photos",
        none: "No photo yet.",
        pinned: (count: number) => `Pinned ${plural(count, "photo", "photos")}`,
        alt: (label: string, index: number) => `${label}, photo ${index}`,
        remove: "Remove photo",
    },
    photoPicker: {
        drop: "Drop photos here, or click to pick some",
        formats: "JPEG, PNG, WebP, GIF or AVIF · up to 10 MB each",
        remove: (name: string) => `Remove ${name}`,
    },
    form: {
        basics: "The basics",
        title: "Title",
        titlePlaceholder: "Grandma's tomato sauce",
        slug: "Slug",
        method: "Method",
        methodPlaceholder:
            "Sweat the onions, add the tomatoes, let it bubble gently…",
        cookingShort: "Cooking",
        heatingShort: "Heating",
        minutes: "min",
        serves: "Serves",
        source: "Source",
        sourcePlaceholder: "https://… where the recipe comes from",
        dressing: "Dressing",
        whatGoesIn: "What goes in",
        linkedPrivate: (labels: string, count: number) =>
            `${labels} ${count === 1 ? "is" : "are"} private: you will be asked to make ${
                count === 1 ? "it" : "them"
            } public when saving.`,
        inTheIndex: "In the index",
        tags: "Tags",
        photos: "Photos",
        create: "Write it in the book",
        save: "Save changes",
    },
    blocks: {
        title: "The write-up",
        text: "Text",
        recipe: "Sub-recipe",
        newRecipe: "New sub-recipe",
        headingPlaceholder: "Heading, e.g. Dressing",
        recipeTitlePlaceholder: "Pizza dough",
        pickRecipe: "Pick a setup…",
        noRecipe: "No setup with that name.",
        addText: "Add text",
        addRecipe: "Add a sub-recipe",
        createRecipe: "Create a sub-recipe",
        remove: "Remove block",
        reorder: "Drag to reorder (or use the arrow keys)",
        empty: "Nothing written yet: add some text or a sub-recipe.",
        subRecipesSum: (duration: string) =>
            `The sum of the sub-recipes is ${duration}`,
    },
    ingredients: {
        placeholder: "Flour, tomato, thyme…",
        empty: "Not in the pantry yet.",
        create: (label: string) => `Create ingredient “${label}”`,
        quantity: "Quantity",
        quantityShort: "Qty",
        unit: "Unit",
        remove: "Remove ingredient",
        reorder: "Drag to reorder (or use the arrow keys)",
        add: "Add an ingredient",
        new: "New ingredient",
    },
    ingredientDialog: {
        title: "New ingredient",
        description:
            "Ingredients are shared: everyone can use them once created.",
        /** The name in the site's language (required). */
        name: "Name",
        namePlaceholder: "Yuzu",
        /** The name in the other language (optional). */
        otherName: "French name",
        otherNameHelp: "Optional. Shown when the site is in French.",
        slug: "Slug",
        unit: "Usual unit",
        unitHelp: "Pre-filled when you add it to a setup.",
        tags: "Tags",
        tagsPlaceholder: "vegetable, spice…",
        submit: "Create ingredient",
        created: (label: string) => `${label} added to the pantry`,
    },
    tagSelect: {
        placeholder: "italian, sauce, vegan…",
        empty: "No tag with that name.",
        create: (name: string) => `Create tag “${name}”`,
        new: "New tag",
        impliedBy: (names: string[]) => `Added with ${names.join(", ")}`,
    },
    tagDialog: {
        title: "New tag",
        editTitle: (name: string) => `Edit “${name}”`,
        description: "Tags are shared: everyone can use them once created.",
        name: "Name",
        namePlaceholder: "brunch",
        parent: "Parent tag",
        noParent: "None (top level)",
        parentHelp:
            "Tagging with this tag also tags with its parent and the parents above.",
        group: "Group",
        groupPlaceholder: "Season, Course…",
        groupHelp:
            "Optional. Sorts the tags under the same parent. Pick an existing one or name a new one.",
        submit: "Create tag",
        save: "Save",
        created: (name: string) => `Tag “${name}” created`,
        saved: (name: string) => `Tag “${name}” saved`,
        delete: "Delete",
    },
    tagsPage: {
        title: "Tags",
        search: "Find a tag",
        new: "New tag",
        empty: "No tag matches.",
        ungrouped: "Other",
        allTags: "All tags",
        focus: (name: string) => `Show only ${name}`,
        addChild: (name: string) => `Add a tag under ${name}`,
        expand: (name: string) => `Show the tags under ${name}`,
        collapse: (name: string) => `Hide the tags under ${name}`,
        summary: (levels: number, count: number) =>
            `${plural(levels, "level", "levels")} · ${plural(count, "tag", "tags")}`,
        setupCount: (count: number) => plural(count, "setup", "setups"),
        ingredientCount: (count: number) =>
            plural(count, "ingredient", "ingredients"),
        countsHelp: "Includes the tags below.",
        edit: (name: string) => `Edit ${name}`,
        renameGroup: (name: string) => `Rename the group ${name}`,
        groupName: "Group name",
        groupSaved: (name: string) => `Group “${name}” saved`,
        deleteTitle: (name: string) => `Delete “${name}”?`,
        deleteDescription:
            "It will be removed from every setup, ingredient and saved view. This cannot be undone.",
        deleteChildren: (count: number, parent: string | null) =>
            `${plural(count, "tag", "tags")} under it will move ${parent ? `under “${parent}”` : "to the top level"}.`,
        deleteConfirm: "Delete",
        deleted: (name: string) => `Tag “${name}” deleted`,
    },
    newPage: {
        eyebrow: "New",
        title: "Add a setup",
        saved: (label: string) => `${label} is in the book`,
        photosFailed: (count: number) =>
            `Saved, but ${plural(count, "photo", "photos")} could not be uploaded`,
    },
    editPage: {
        eyebrow: "Edit",
        saved: (label: string) => `${label} is updated`,
        notOwner: "Only its author can edit this setup",
        backTo: (label: string) => `Back to ${label}`,
    },
    commis: {
        eyebrow: "Prep",
        title: "What are we cooking?",
        intro: "Pick your setups: you get the shopping list and every component to prepare, in the order to cook them.",
        newTitle: "New cook-up",
        name: "Name",
        namePlaceholder: "Sunday lunch",
        date: "Date",
        setups: "Setups",
        noneSelected: "No setup picked yet: tap the ones to cook below.",
        unselect: (label: string) => `Remove ${label}`,
        submit: "Chop chop!",
        created: (name: string) => `${name}: on the stove`,
        listTitle: "Your cook-ups",
        empty: "No cook-up yet.",
        today: "Today",
    },
    tambouille: {
        back: "Back to prep",
        edit: "Edit",
        save: "Save",
        print: "Print",
        delete: "Delete",
        deleteTitle: (name: string) => `Delete ${name}?`,
        deleteDescription:
            "The cook-up goes away. Its setups stay in the book.",
        deleted: (name: string) => `${name} deleted`,
        stepCount: (count: number) => plural(count, "step", "steps"),
        shopping: "Shopping list",
        nothingToBuy: "Nothing to buy.",
        pantry: "Check you have",
        pantryHint: "Measured by the spoon or the pinch.",
        cooking: "Cooking",
        component: "Component",
        batchesTitle: (count: number) => `Make it ${count} times`,
        ingredientsFor: (count: number) => `Ingredients, ×${count}`,
        with: "With",
        for: "For",
        openSetup: "Open the setup",
        markDone: (label: string) => `${label} is done`,
        noSetups: "None of its setups can be read anymore.",
    },
    errorPage: {
        notFound: "This page fell out of the book",
        generic: "Something burnt",
    },
    /** Messages for API error codes; others show the server's message. */
    apiErrors: {
        signInRequired: "Sign in to do this",
        SetupAlreadyExists: "A setup with this slug already exists",
        IngredientAlreadyExists: "An ingredient with this slug already exists",
        TagAlreadyExists: "This tag already exists",
        TagNotFound: "This tag no longer exists",
        TagCycle: "A tag cannot be put under one of its own tags",
        TagGroupAlreadyExists: "This parent already has a group by that name",
        TagGroupNotFound: "This group no longer exists",
        SetupNotFound: "This setup does not exist, or you cannot see it",
        IngredientNotFound: "An ingredient no longer exists",
        SetupCycle:
            "A setup cannot be made of itself, even through its sub-setups",
        SetupUsedByPublicSetups:
            "This setup is used by public setups, so it must stay public",
        InvalidSubSetupVisibility:
            "Sub-setups of a public setup must be public too",
        SetupVisibilityConflict:
            "Visibility changed meanwhile. Refresh and try again",
        TambouilleNotFound: "This cook-up does not exist",
    } as Record<string, string>,
    /** Validation messages of the shared schemas, keyed by their English text. */
    validation: {} as Record<string, string>,
};

export type Messages = typeof en;

const fr: Messages = {
    language: {
        label: "Langue",
        english: "English",
        french: "Français",
    },
    common: {
        cancel: "Annuler",
        close: "Fermer",
        tryAgain: "Réessayer",
        backToIndex: "Retour au sommaire",
        public: "Public",
        private: "Privé",
        other: "Autres",
    },
    layout: {
        newSetup: "Nouvelle recette",
        tags: "Étiquettes",
        prep: "Commis",
        footer: "La cuisine est généreuse",
    },
    user: {
        signIn: "Se connecter",
        account: "Compte",
        signOut: "Se déconnecter",
    },
    auth: {
        failed: "La connexion a échoué, réessayez",
        couldNotSignIn: "Impossible de vous connecter",
        signingIn: "Connexion en cours…",
    },
    units: {
        g: "g",
        kg: "kg",
        ml: "ml",
        cl: "cl",
        l: "l",
        tsp: "c. à c.",
        tbsp: "c. à s.",
        cup: "tasse",
        pinch: "pincée",
        piece: "pièce",
        clove: "gousse",
        slice: "tranche",
        bunch: "botte",
        sprig: "brin",
        can: "boîte",
    },
    meta: {
        cookingDuration: "Durée de préparation",
        heatingDuration: "Durée de cuisson",
        serves: "Portions",
        servesCount: (count: number) =>
            `${count} ${count === 1 ? "personne" : "personnes"}`,
        components: "Composants",
        componentCount: (count: number) =>
            plural(count, "composant", "composants"),
    },
    setups: {
        count: (count: number) => plural(count, "recette", "recettes"),
        nothingMatches: "Aucun résultat",
        emptySignedIn: "Élargissez les filtres, ou ajoutez une recette.",
        emptySignedOut:
            "Élargissez les filtres, ou connectez-vous pour voir vos recettes privées.",
    },
    filters: {
        label: "Filtres",
        search: "Rechercher une recette",
        scopeLabel: "Type de recette",
        scopeChip: "Type",
        scopeAll: "Toutes",
        scopeRoot: "Plats",
        scopeNested: "Composants",
        matchLabel: "Correspondance des étiquettes",
        anyTag: "Une étiquette",
        anyTagTitle: "A au moins une des étiquettes choisies",
        allTags: "Toutes",
        allTagsTitle: "A toutes les étiquettes choisies",
        clear: "Effacer",
        selectedCount: (count: number) =>
            `${count} ${count === 1 ? "choisie" : "choisies"}`,
    },
    views: {
        label: "Vues",
        all: "Toutes les recettes",
        delete: (name: string) => `Supprimer la vue ${name}`,
        saveAsView: "Enregistrer la vue",
        namePlaceholder: "Nommer cette vue",
        nameLabel: "Nom de la vue",
        save: "Enregistrer",
        saved: (name: string) => `Vue « ${name} » enregistrée`,
    },
    card: {
        root: "Plat",
        rootTitle: "Un plat à part entière",
    },
    rootToggle: {
        label: "Plat à part entière",
        dish: "Plat",
        component: "Composant",
        dishTitle: "Un plat à part entière : listé parmi les plats",
        componentTitle: "Un composant, fait pour entrer dans d’autres recettes",
    },
    visibility: {
        privateTagTitle: "Vous seul voyez cette recette",
        publicTitle: "Tout le monde peut la lire, même sans compte",
        privateTitle: "Vous seul la voyez",
        nowPublic: (label: string) => `${label} est maintenant publique`,
        nowPrivate: (label: string) => `${label} est maintenant privée`,
    },
    publishDialog: {
        title: "Une recette publique doit avoir des sous-recettes publiques",
        description:
            "Tout ce qui compose une recette publique doit aussi être public.",
        ownList: "Ces sous-recettes, à vous, sont privées :",
        foreign: (count: number) =>
            `${
                count === 1
                    ? "Une sous-recette privée appartient à quelqu’un d’autre"
                    : `${count} sous-recettes privées appartiennent à quelqu’un d’autre`
            } : cette recette ne peut pas devenir publique. Retirez-${
                count === 1 ? "la" : "les"
            } d’abord du déroulé.`,
        publishAll: "Tout rendre public",
    },
    detail: {
        rootSetup: "Plat",
        edit: "Modifier",
        noMethod: "Pas encore de préparation écrite.",
        ingredients: "Ingrédients",
        usedIn: "Utilisée dans",
        with: "Avec",
        sourceFrom: (host: string) => `D’après ${host}`,
        delete: "Supprimer",
        deleteTitle: (label: string) => `Supprimer « ${label} » ?`,
        deleteDescription:
            "La recette, ses photos et ses étapes disparaissent définitivement.",
        deleteUsedIn: (labels: string) =>
            `Elle est aussi retirée des recettes qui l’utilisent : ${labels}.`,
        deleted: (label: string) => `« ${label} » supprimée`,
    },
    gallery: {
        title: "Photos",
        add: "Ajouter des photos",
        none: "Pas encore de photo.",
        pinned: (count: number) =>
            `${plural(count, "photo ajoutée", "photos ajoutées")}`,
        alt: (label: string, index: number) => `${label}, photo ${index}`,
        remove: "Retirer la photo",
    },
    photoPicker: {
        drop: "Déposez des photos ici, ou cliquez pour en choisir",
        formats: "JPEG, PNG, WebP, GIF ou AVIF · 10 Mo max. chacune",
        remove: (name: string) => `Retirer ${name}`,
    },
    form: {
        basics: "L’essentiel",
        title: "Titre",
        titlePlaceholder: "La sauce tomate de mamie",
        slug: "Identifiant",
        method: "Étapes",
        methodPlaceholder:
            "Faire suer les oignons, ajouter les tomates, laisser mijoter…",
        cookingShort: "Préparation",
        heatingShort: "Cuisson",
        minutes: "min",
        serves: "Portions",
        source: "Source",
        sourcePlaceholder: "https://… d’où vient la recette",
        dressing: "Dressage",
        whatGoesIn: "Ingrédients",
        linkedPrivate: (labels: string, count: number) =>
            `${labels} ${count === 1 ? "est privée" : "sont privées"} : on vous proposera de ${
                count === 1 ? "la" : "les"
            } rendre publique${count === 1 ? "" : "s"} à l’enregistrement.`,
        inTheIndex: "Dans le sommaire",
        tags: "Étiquettes",
        photos: "Photos",
        create: "L’écrire dans le recueil",
        save: "Enregistrer",
    },
    blocks: {
        title: "Le déroulé",
        text: "Texte",
        recipe: "Sous-recette",
        newRecipe: "Nouvelle sous-recette",
        headingPlaceholder: "Titre, ex. Dressage",
        recipeTitlePlaceholder: "Pâte à pizza",
        pickRecipe: "Choisir une recette…",
        noRecipe: "Aucune recette de ce nom.",
        addText: "Ajouter un texte",
        addRecipe: "Ajouter une sous-recette",
        createRecipe: "Créer une sous-recette",
        remove: "Retirer le bloc",
        reorder: "Glisser pour réordonner (ou flèches du clavier)",
        empty: "Rien d’écrit pour l’instant : ajoutez un texte ou une sous-recette.",
        subRecipesSum: (duration: string) =>
            `La somme des sous-recettes est de ${duration}`,
    },
    ingredients: {
        placeholder: "Farine, tomate, thym…",
        empty: "Pas encore dans le garde-manger.",
        create: (label: string) => `Créer l’ingrédient « ${label} »`,
        quantity: "Quantité",
        quantityShort: "Qté",
        unit: "Unité",
        remove: "Retirer l’ingrédient",
        reorder: "Glisser pour réordonner (ou flèches du clavier)",
        add: "Ajouter un ingrédient",
        new: "Nouvel ingrédient",
    },
    ingredientDialog: {
        title: "Nouvel ingrédient",
        description:
            "Les ingrédients sont partagés : tout le monde peut les utiliser une fois créés.",
        name: "Nom",
        namePlaceholder: "Yuzu",
        otherName: "Nom en anglais",
        otherNameHelp:
            "Facultatif. Affiché quand le site est en anglais ; à défaut, le nom français.",
        slug: "Identifiant",
        unit: "Unité habituelle",
        unitHelp: "Pré-remplie quand vous l’ajoutez à une recette.",
        tags: "Étiquettes",
        tagsPlaceholder: "vegetable, spice…",
        submit: "Créer l’ingrédient",
        created: (label: string) => `${label} ajouté au garde-manger`,
    },
    tagSelect: {
        placeholder: "italien, sauce, vegan…",
        empty: "Aucune étiquette de ce nom.",
        create: (name: string) => `Créer l’étiquette « ${name} »`,
        new: "Nouvelle étiquette",
        impliedBy: (names: string[]) => `Ajoutée avec ${names.join(", ")}`,
    },
    tagDialog: {
        title: "Nouvelle étiquette",
        editTitle: (name: string) => `Modifier « ${name} »`,
        description:
            "Les étiquettes sont partagées : tout le monde peut les utiliser une fois créées.",
        name: "Nom",
        namePlaceholder: "brunch",
        parent: "Étiquette parente",
        noParent: "Aucune (premier niveau)",
        parentHelp:
            "Mettre cette étiquette ajoute aussi sa parente et les parentes au-dessus.",
        group: "Groupe",
        groupPlaceholder: "Saison, Service…",
        groupHelp:
            "Facultatif. Range les étiquettes d’une même parente. Choisissez-en un ou nommez-en un nouveau.",
        submit: "Créer l’étiquette",
        save: "Enregistrer",
        created: (name: string) => `Étiquette « ${name} » créée`,
        saved: (name: string) => `Étiquette « ${name} » enregistrée`,
        delete: "Supprimer",
    },
    tagsPage: {
        title: "Étiquettes",
        search: "Chercher une étiquette",
        new: "Nouvelle étiquette",
        empty: "Aucune étiquette ne correspond.",
        ungrouped: "Autres",
        allTags: "Toutes les étiquettes",
        focus: (name: string) => `N’afficher que ${name}`,
        addChild: (name: string) => `Ajouter une étiquette sous ${name}`,
        expand: (name: string) => `Afficher les étiquettes sous ${name}`,
        collapse: (name: string) => `Masquer les étiquettes sous ${name}`,
        summary: (levels: number, count: number) =>
            `${plural(levels, "niveau", "niveaux")} · ${plural(count, "étiquette", "étiquettes")}`,
        setupCount: (count: number) => plural(count, "recette", "recettes"),
        ingredientCount: (count: number) =>
            plural(count, "ingrédient", "ingrédients"),
        countsHelp: "Compte aussi les étiquettes en dessous.",
        edit: (name: string) => `Modifier ${name}`,
        renameGroup: (name: string) => `Renommer le groupe ${name}`,
        groupName: "Nom du groupe",
        groupSaved: (name: string) => `Groupe « ${name} » enregistré`,
        deleteTitle: (name: string) => `Supprimer « ${name} » ?`,
        deleteDescription:
            "Elle sera retirée de toutes les recettes, ingrédients et vues enregistrées. C’est définitif.",
        deleteChildren: (count: number, parent: string | null) =>
            `${plural(count, "étiquette", "étiquettes")} en dessous ${count === 1 ? "passera" : "passeront"} ${parent ? `sous « ${parent} »` : "au premier niveau"}.`,
        deleteConfirm: "Supprimer",
        deleted: (name: string) => `Étiquette « ${name} » supprimée`,
    },
    newPage: {
        eyebrow: "Nouvelle",
        title: "Ajouter une recette",
        saved: (label: string) => `${label} est dans le recueil`,
        photosFailed: (count: number) =>
            `Enregistrée, mais ${plural(count, "photo n’a", "photos n’ont")} pas pu être envoyée${count === 1 ? "" : "s"}`,
    },
    editPage: {
        eyebrow: "Modifier",
        saved: (label: string) => `${label} est à jour`,
        notOwner: "Seul son auteur peut modifier cette recette",
        backTo: (label: string) => `Retour à ${label}`,
    },
    commis: {
        eyebrow: "Commis",
        title: "On cuisine quoi ?",
        intro: "Choisissez vos recettes : vous obtenez la liste de courses et toutes les préparations, dans l’ordre où les faire.",
        newTitle: "Nouvelle tambouille",
        name: "Nom",
        namePlaceholder: "Déjeuner du dimanche",
        date: "Date",
        setups: "Recettes",
        noneSelected:
            "Aucune recette choisie : touchez celles à cuisiner ci-dessous.",
        unselect: (label: string) => `Retirer ${label}`,
        submit: "Tambouille !",
        created: (name: string) => `${name} : c’est sur le feu`,
        listTitle: "Vos tambouilles",
        empty: "Pas encore de tambouille.",
        today: "Aujourd’hui",
    },
    tambouille: {
        back: "Retour au commis",
        edit: "Modifier",
        save: "Enregistrer",
        print: "Imprimer",
        delete: "Supprimer",
        deleteTitle: (name: string) => `Supprimer ${name} ?`,
        deleteDescription:
            "La tambouille disparaît. Ses recettes restent dans le recueil.",
        deleted: (name: string) => `${name} supprimée`,
        stepCount: (count: number) => plural(count, "étape", "étapes"),
        shopping: "Liste de courses",
        nothingToBuy: "Rien à acheter.",
        pantry: "Vérifiez que vous avez",
        pantryHint: "Mesuré à la cuillère ou à la pincée.",
        cooking: "En cuisine",
        component: "Préparation",
        batchesTitle: (count: number) => `À faire ${count} fois`,
        ingredientsFor: (count: number) => `Ingrédients, ×${count}`,
        with: "Avec",
        for: "Pour",
        openSetup: "Ouvrir la recette",
        markDone: (label: string) => `${label} est prête`,
        noSetups: "Aucune de ses recettes n’est plus lisible.",
    },
    errorPage: {
        notFound: "Cette page est tombée du recueil",
        generic: "Quelque chose a brûlé",
    },
    apiErrors: {
        signInRequired: "Connectez-vous pour faire cela",
        SetupAlreadyExists: "Une recette avec cet identifiant existe déjà",
        IngredientAlreadyExists:
            "Un ingrédient avec cet identifiant existe déjà",
        TagAlreadyExists: "Cette étiquette existe déjà",
        TagNotFound: "Cette étiquette n’existe plus",
        TagCycle:
            "Une étiquette ne peut pas être rangée sous une de ses propres étiquettes",
        TagGroupAlreadyExists: "Cette parente a déjà un groupe de ce nom",
        TagGroupNotFound: "Ce groupe n’existe plus",
        SetupNotFound:
            "Cette recette n’existe pas, ou vous ne pouvez pas la voir",
        IngredientNotFound: "Un ingrédient n’existe plus",
        SetupCycle:
            "Une recette ne peut pas être composée d’elle-même, même via ses sous-recettes",
        SetupUsedByPublicSetups:
            "Cette recette est utilisée par des recettes publiques : elle doit rester publique",
        InvalidSubSetupVisibility:
            "Les sous-recettes d’une recette publique doivent aussi être publiques",
        SetupVisibilityConflict:
            "La visibilité a changé entre-temps. Rechargez et réessayez",
        TambouilleNotFound: "Cette tambouille n’existe pas",
    },
    validation: {
        "A slug is required": "L’identifiant est obligatoire",
        "Lowercase letters, digits and dashes":
            "Minuscules, chiffres et tirets uniquement",
        "Give your setup a title": "Donnez un titre à votre recette",
        "Enter a duration": "Indiquez une durée",
        "A duration cannot be negative": "Une durée ne peut pas être négative",
        "Serves at least one": "Au moins une portion",
        "Tags cannot contain commas":
            "Une étiquette ne peut pas contenir de virgule",
        "Pick an ingredient": "Choisissez un ingrédient",
        "Enter a quantity": "Indiquez une quantité",
        "Must be more than zero": "Doit être supérieur à zéro",
        "Each ingredient can only be listed once":
            "Chaque ingrédient ne peut figurer qu’une fois",
        "Name the ingredient": "Nommez l’ingrédient",
        "Name the tag": "Nommez l’étiquette",
        "Name the group": "Nommez le groupe",
        "Name your view": "Nommez votre vue",
        "Name your cook-up": "Nommez votre tambouille",
        "Pick a date": "Choisissez une date",
        "Pick at least one setup": "Choisissez au moins une recette",
        "Each setup can only be picked once":
            "Chaque recette ne peut être choisie qu’une fois",
        "Pick a setup": "Choisissez une recette",
        "Each setup can only be used once":
            "Chaque recette ne peut servir qu’une fois",
    },
};

export const MESSAGES = { en, fr } as const;
export type Lang = keyof typeof MESSAGES;
