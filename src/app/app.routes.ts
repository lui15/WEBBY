import { Routes } from '@angular/router';
import { authGuard } from './core/auth.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', canActivate: [authGuard], title: 'Las 3 webs · Webby', loadComponent: () => import('./pages/comparar.page').then((m) => m.CompararPage) },
  { path: 'entrar', title: 'Entrar · Webby', loadComponent: () => import('./pages/entrar').then((m) => m.EntrarPage) },
  { path: 'informe', canActivate: [authGuard], title: 'Informe · Webby', loadComponent: () => import('./pages/informe.page').then((m) => m.InformePage) },
  { path: 'ajustes', canActivate: [authGuard], title: 'Ajustes · Webby', loadComponent: () => import('./pages/ajustes.page').then((m) => m.AjustesPage) },
  { path: 'web/:site', pathMatch: 'full', redirectTo: 'web/:site/resumen' },
  { path: 'web/:site/:vista', canActivate: [authGuard], title: 'Webby', loadComponent: () => import('./pages/web/web.page').then((m) => m.WebPage) },
  { path: '**', redirectTo: '' },
];
