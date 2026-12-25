import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Public } from "@thallesp/nestjs-better-auth";
import { CurrentTenant } from "../auth/current-tenant.decorator";
import { Tenant } from "../auth/tenant.type";
import { BusinessService } from "./business.service";
import {
  RegisterDeviceSerialDto,
  UpdateActivitiesDto,
  UpdateBusinessProfileDto,
  UpdateModulesDto,
} from "./dto/business.dto";

@ApiTags("business")
@Controller("api/v1/business")
export class BusinessController {
  constructor(private readonly businessService: BusinessService) {}

  private assertOwner(tenant: Tenant): void {
    if (tenant.role !== 'OWNER') {
      throw new ForbiddenException('Seul le propriétaire de l’entreprise peut modifier sa configuration');
    }
  }

  /**
   * Retourne la taxonomie commerciale complète (Secteurs, Activités et Modules disponibles).
   * Accessible publiquement pour permettre l'initialisation des interfaces Web et Desktop.
   */
  @Public()
  @Get("taxonomy")
  getTaxonomy() {
    return this.businessService.getTaxonomy();
  }

  /**
   * Retourne le profil, les activités, les modules et les membres de l'entreprise active.
   */
  @Get("profile")
  async getProfile(@CurrentTenant() tenant: Tenant) {
    return this.businessService.getBusinessProfile(tenant.businessId);
  }

  /**
   * Met à jour les informations générales de l'entreprise active.
   */
  @Patch("profile")
  async updateProfile(
    @CurrentTenant() tenant: Tenant,
    @Body() dto: UpdateBusinessProfileDto,
  ) {
    this.assertOwner(tenant);
    return this.businessService.updateBusinessProfile(tenant.businessId, dto);
  }

  /**
   * Met à jour les activités commerciales de l'entreprise.
   * Conserve strictement toutes les données historiques (aucun effacement).
   */
  @Put("activities")
  @HttpCode(HttpStatus.OK)
  async updateActivities(
    @CurrentTenant() tenant: Tenant,
    @Body() dto: UpdateActivitiesDto,
  ) {
    this.assertOwner(tenant);
    return this.businessService.updateBusinessActivities(tenant.businessId, dto.activities);
  }

  /**
   * Active ou désactive les modules fonctionnels de l'entreprise (IMEI, Garanties, Unités, etc.).
   */
  @Put("modules")
  @HttpCode(HttpStatus.OK)
  async updateModules(
    @CurrentTenant() tenant: Tenant,
    @Body() dto: UpdateModulesDto,
  ) {
    this.assertOwner(tenant);
    return this.businessService.updateBusinessModules(tenant.businessId, dto.modules);
  }

  /**
   * Liste les numéros de série et IMEI pour l'entreprise active (optionnellement filtré par variante).
   */
  @Get("serials")
  async listSerials(
    @CurrentTenant() tenant: Tenant,
    @Query("variantId") variantId?: string,
  ) {
    return this.businessService.getDeviceSerials(tenant.businessId, variantId);
  }

  /**
   * Enregistre un nouveau numéro de série ou IMEI dans l'inventaire.
   */
  @Post("serials")
  @HttpCode(HttpStatus.CREATED)
  async registerSerial(
    @CurrentTenant() tenant: Tenant,
    @Body() dto: RegisterDeviceSerialDto,
  ) {
    return this.businessService.registerDeviceSerial(tenant.businessId, dto);
  }
}
