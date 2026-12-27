import {CedarIconDirective} from './directives/cedar-icon.directive';
import {NgModule} from '@angular/core';
import {CommonModule} from '@angular/common';
import {TranslatePipe} from '@ngx-translate/core';
import {SpinnerComponent} from './components/spinner/spinner.component';
import {HomeComponent} from './pages/home/home.component';
import {PageNotFoundComponent} from './pages/page-not-found/page-not-found.component';
import {NavbarComponent} from './components/navbar/navbar.component';
import {ArtifactErrorComponent} from './components/artifact-error/artifact-error.component';
import {MaterialModule} from '../../modules/material-module';
import {LegendComponent} from './components/legend/legend.component';
import {FooterComponent} from './components/footer/footer.component';
import {ArtifactHeadingComponent} from './components/artifact-heading/artifact-heading.component';
import {ArtifactDownloadComponent} from './components/artifact-download/artifact-download.component';


@NgModule({
  imports: [
    CedarIconDirective,
    CommonModule,
    TranslatePipe,
    MaterialModule,

  ],
  declarations: [
    SpinnerComponent,
    HomeComponent,
    PageNotFoundComponent,
    ArtifactErrorComponent,
    NavbarComponent,
    FooterComponent,
    LegendComponent,
    ArtifactHeadingComponent,
    ArtifactDownloadComponent,
  ],
  exports: [
    CedarIconDirective,
    CommonModule,
    TranslatePipe,
    SpinnerComponent,
    ArtifactErrorComponent,
    NavbarComponent,
    FooterComponent,
    LegendComponent,
    ArtifactHeadingComponent,
    ArtifactDownloadComponent,
  ]
})
export class SharedModule {
}
