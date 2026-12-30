<?php

declare(strict_types=1);
/**
 * Automatio for FOSSBilling.
 *
 * @copyright Automatio (https://automatio.ai)
 * @license https://opensource.org/license/mit MIT
 */

namespace Box\Mod\Automatio\Api;

use FOSSBilling\Validation\Api\RequiredParams;

class Admin extends \FOSSBilling\Api\AbstractApi
{
    /**
     * What the panel on the open page needs. Null when there is nothing to show.
     */
    public function panel(): ?array
    {
        return $this->getService()->getPanel($this->getIdentity());
    }

    /**
     * One call of the panel beside a support ticket.
     *
     * @optional string $kind - research or check
     * @optional string $text - the question, the text to check or the address of a page
     * @optional string $intent - 32 hexadecimal characters, the same for a repeated question
     * @optional string $ref - the task, as the first answer named it
     */
    #[RequiredParams(['ticket_id' => 'Ticket ID is missing', 'do' => 'The action is missing'])]
    public function ask(array $data): array
    {
        $this->checkPermissions('automatio', 'ask');
        $this->checkPermissions('support', 'view');

        return $this->getService()->answer($this->getIdentity(), $data);
    }

    /**
     * Tells whether a key is stored. The key itself is never returned.
     */
    public function key_exists(): bool
    {
        $this->mayManage();

        return $this->getService()->hasKey();
    }

    /**
     * Checks an API key with Automatio and stores it encrypted.
     */
    public function key_save(array $data): bool
    {
        $this->mayManage();

        return $this->getService()->saveKey(is_string($data['api_key'] ?? null) ? trim($data['api_key']) : '');
    }

    /**
     * Removes the stored API key.
     */
    public function key_remove(): bool
    {
        $this->mayManage();

        return $this->getService()->removeKey();
    }

    private function mayManage(): void
    {
        $this->getDi()['mod_service']('Extension')->hasManagePermission('automatio');
    }
}
