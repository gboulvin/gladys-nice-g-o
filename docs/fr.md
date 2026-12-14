# Nice G.O.

Portes de garage Nice G.O. : ouvrir, fermer, état, éclairage

Cette intégration relie Gladys au **cloud Nice G.O.**, le service derrière l'application Nice G.O. Elle lit et commande les portes de garage de votre compte. Elle passe par Internet : il n'y a pas de connexion locale.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis la boutique des intégrations externes.
2. Cherchez **Nice G.O.** et cliquez sur **Installer**.
3. Attendez le démarrage du conteneur : l'intégration apparaît dans la liste.

## Configuration

Ouvrez l'onglet **Configuration** de l'intégration :

- **E-mail** et **Mot de passe** : ceux de votre compte Nice G.O. (celui de l'application Nice G.O.). Le mot de passe sert uniquement à la connexion et n'est jamais écrit dans les journaux.
- **Intervalle de rafraîchissement (s)** : fréquence de lecture des portes dans le cloud (60 s minimum, 60 par défaut).

Enregistrez, puis utilisez **Tester la connexion** : le message indique combien de portes ont été trouvées, ou pourquoi la connexion a échoué.

## Utilisation

Ouvrez **Découverte** et ajoutez les portes de garage de votre compte. Chaque porte devient un appareil Gladys avec :

- **Porte** : ouverte (1) / fermée (0). Une porte en cours d'ouverture ou de fermeture compte comme ouverte (elle n'est plus fermée). Envoyer une valeur ouvre ou ferme la porte.
- **Éclairage** : l'éclairage de la porte, quand elle en a un.

Les états sont rafraîchis selon l'intervalle choisi, et quelques secondes après chaque commande.

## Scènes et tableaux de bord

**Déclencheurs**

- _L'état d'une porte de garage a changé_ : une porte s'ouvre, est ouverte, se ferme ou est fermée. Filtre sur la porte et le nouvel état ; variables : nom de la porte, nouvel état, état précédent.
- _Porte de garage en ligne ou hors ligne_ : une porte a perdu ou retrouvé sa connexion au cloud.

**Actions**

- _Ouvrir une porte de garage_, _Fermer une porte de garage_ et _Éclairage de la porte de garage_ (allumer / éteindre). Chacune renvoie `sent`.
- _Lire l'état d'une porte de garage_ : renvoie `status` (open, closed, opening, closing), `light` et `online` pour les actions suivantes de la scène.

**Widget de tableau de bord** _Porte de garage_ : choisissez une porte ; il affiche l'état, la connexion, l'éclairage en direct, et les boutons pour ouvrir (avec confirmation), fermer et commander l'éclairage.

## Limites

Le cloud Nice G.O. n'est pas une API publique : Nice peut la modifier sans préavis. Les commandes passent par Internet : elles ne fonctionnent plus si votre connexion ou le cloud est en panne.

## Aide

Une question ou un problème ? Demandez sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/gboulvin/gladys-nice-g-o/issues).
