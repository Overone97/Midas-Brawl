; Les liens midasbrawl:// (retour de la connexion Google) disparaissent avec le jeu.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegKey HKCU "Software\Classes\midasbrawl"
  ${endIf}
!macroend
