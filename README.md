# Flocko Wars

Jeu de conquete de territoire multijoueur en temps reel sur une carte du monde (donnees Natural Earth, domaine public).

## Lancer en local
    npm install
    npm start        # http://localhost:3000

## Deployer sur Render
Cree un **Web Service** (pas un Static Site) depuis ce depot : build `npm install`, start `npm start`.
Les WebSockets passent sur le meme port, rien d'autre a configurer.

## Jouer
- Choisis un pseudo, rejoins une partie publique, cree une partie privee (code) ou lance une partie solo.
- Pendant la phase de depart, clique sur la carte pour poser ton point de depart.
- Clique sur un territoire voisin (neutre ou ennemi) pour l attaquer. Deux curseurs : force d attaque, et répartition troupes / travailleurs (les travailleurs produisent de l or). Collines et montagnes ralentissent la conquête et la rendent plus coûteuse.
- Molette ou pincement pour zoomer, glisser pour deplacer la carte.
- Les places vides sont remplies par des bots. Il faut controler 60 % des terres pour gagner.

## Structures (phase 2)
Clique sur une de tes tuiles en jeu pour construire : Ville (+1500 de population max), Port (côte, or passif, bateaux en phase 3),
Poste de défense (attaques x1,6 plus coûteuses dans 8 tuiles), Usine (trains vers les structures à moins de 30 tuiles, or en plus).
Le prix de chaque type augmente de 35 % à chaque construction. Une structure conquise change de propriétaire.

## Mer (phase 3)
- Bateau de troupes : bouton « Bateau » (ou touche B) puis clic sur une côte cible. Il part du port le plus proche sur la même mer. Un clic sur un joueur qui n'est pas à ta frontière lance un bateau automatiquement. 3 bateaux en mer maximum.
- Navire de guerre : clic sur un de tes ports, « Navire de guerre » (prix +25 % à chaque achat, 5 maximum). Il patrouille, poursuit et coule les bateaux ennemis.
- Navires marchands : automatiques entre ports d'une même mer. Gain de 0,6 or par tuile parcourue pour le propriétaire, la moitié pour le port d'arrivée. Coulés, ils ne rapportent rien (20 or au navire de guerre qui les coule).
- Les mers fermées (Caspienne) sont séparées de l'océan. La haute mer est affichée plus sombre.

## Diplomatie (phase 4)
- Clique sur un joueur dans le classement : proposer une alliance, rompre, donner 25 % de tes troupes ou de ton or à un allié, ou le mettre en sourdine.
- Une alliance dure 5 minutes, 3 alliés au maximum. Les alliés ne peuvent pas s'attaquer ni se couler. Les demandes expirent au bout de 30 s.
- Rompre une alliance te marque comme traître (⚠) pendant 5 minutes pour tous les joueurs. Les bots refusent les traîtres et les joueurs qui ont trahi 2 fois.
- Chat (80 caractères, 1 message toutes les 3 s) et 12 emojis rapides. Les évènements (alliances, trahisons) s'affichent en haut à gauche de la carte.
