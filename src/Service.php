<?php

declare(strict_types=1);
/**
 * Automatio for FOSSBilling.
 *
 * @copyright Automatio (https://automatio.ai)
 * @license https://opensource.org/license/mit MIT
 */

namespace Box\Mod\Automatio;

use Box\Mod\Automatio\Agent\Client;
use Box\Mod\Automatio\Agent\Desk;
use Box\Mod\Automatio\Agent\Markdown;
use FOSSBilling\Http\RequestFactory;
use FOSSBilling\InformationException;
use FOSSBilling\InjectionAwareInterface;
use FOSSBilling\Interfaces\WidgetProviderInterface;
use FOSSBilling\Tools;

class Service implements InjectionAwareInterface, WidgetProviderInterface
{
    private const EXTENSION = 'mod_automatio';
    private const AGENT = 'fossbilling-automatio/1.0.0';

    protected ?\Pimple\Container $di = null;

    public function setDi(\Pimple\Container $di): void
    {
        $this->di = $di;
    }

    public function getDi(): ?\Pimple\Container
    {
        return $this->di;
    }

    public function getModulePermissions(): array
    {
        return [
            'ask' => [
                'type' => 'bool',
                'display_name' => __trans('Ask Automatio'),
                'description' => __trans('Allows the staff member to ask beside a support ticket. Every question uses credits of the stored API key.'),
            ],
            'manage_settings' => [],
        ];
    }

    /** FOSSBilling has no slot on the ticket page itself, so the widget sits below the content and shows only there. */
    public function getWidgets(): array
    {
        return [['slot' => 'admin.theme.content.after', 'template' => 'mod_automatio_ticket']];
    }

    public function uninstall(): bool
    {
        $this->di['dbal']->executeStatement('DELETE FROM extension_meta WHERE extension = ?', [self::EXTENSION]);
        $this->di['cache']->delete('config_' . self::EXTENSION);

        return true;
    }

    /**
     * What the widget needs on the page that is open now, or null when this is not a ticket or the
     * signed-in person may not ask here.
     *
     * @return array{id: int, subject: string, ready: bool, may_note: bool, may_set_up: bool}|null
     */
    public function getPanel(\Model_Admin $admin): ?array
    {
        $path = RequestFactory::getRoutePath($this->di['request']);
        if (preg_match('~/support/ticket/(\d+)(?:/message/\d+)?/?$~', $path, $found) !== 1 || !$this->mayAsk($admin)) {
            return null;
        }

        try {
            $ticket = $this->di['mod_service']('Support')->getTicketById((int) $found[1]);
        } catch (\Exception) {
            return null;
        }

        return [
            'id' => (int) $ticket->getId(),
            'subject' => trim((string) $ticket->getSubject()),
            'ready' => $this->hasKey(),
            'may_note' => $this->may($admin, 'support', 'manage_tickets'),
            'may_set_up' => $this->may($admin, 'automatio', 'manage_settings'),
        ];
    }

    /**
     * Answers one call of the panel. No call waits for a task: the browser asks again every few seconds.
     *
     * @param array<string, mixed> $data
     *
     * @return array<string, mixed>
     */
    public function answer(\Model_Admin $admin, array $data): array
    {
        $support = $this->di['mod_service']('Support');
        $ticket = $support->getTicketById((int) $data['ticket_id']);
        $key = $this->getKey();
        if ($key === '') {
            return ['ok' => false, 'again' => false, 'message' => __trans('An API key is missing.')];
        }

        $note = function (string $title, string $html, string $markdown) use ($support, $ticket, $admin): array {
            $this->di['mod_service']('Staff')->checkPermissionsAndThrowException('support', 'manage_tickets', null, $admin);
            // FOSSBilling keeps notes without tags. A space after "<" leaves text such as "<50 ms" whole.
            $text = preg_replace('~<(?=\S)~', '< ', Markdown::toText($title . "\n\n" . $markdown));
            $support->noteCreate($ticket, $admin, Tools::sanitizePlainText((string) $text));

            return ['message' => __trans('Saved as an internal note. Reload the page to see it under Notes.')];
        };

        // The person and the ticket are part of every task id, so nobody can read a task they did not start here.
        return (new Desk($this->client($key), $key, $admin->id . '|' . $ticket->getId(), $note))->handle($data);
    }

    /** Checks the key with Automatio, which is free, and keeps it. */
    public function saveKey(string $key): bool
    {
        if ($key === '') {
            throw new InformationException('Paste the key first.');
        }

        try {
            $about = $this->client($key)->key();
        } catch (Agent\AutomatioException $e) {
            throw new InformationException($e->getMessage(), null, 0, true);
        }
        if (($about['capabilities']['agent']['granted'] ?? true) === false) {
            throw new InformationException('This key cannot run tasks. Tick "Agent runs" on the key in Automatio.');
        }

        // Encrypted once more by itself, because FOSSBilling's own config_get answers with the readable settings.
        return $this->store(['key' => $this->di['crypt']->encrypt($key)]);
    }

    public function removeKey(): bool
    {
        return $this->store([]);
    }

    public function hasKey(): bool
    {
        return $this->getKey() !== '';
    }

    private function getKey(): string
    {
        $stored = $this->di['mod_service']('Extension')->getConfig(self::EXTENSION)['key'] ?? null;
        $key = is_string($stored) && $stored !== '' ? $this->di['crypt']->decrypt($stored) : false;

        return is_string($key) ? $key : '';
    }

    /** @param array<string, string> $settings */
    private function store(array $settings): bool
    {
        return $this->di['mod_service']('Extension')->setConfig(['ext' => self::EXTENSION] + $settings);
    }

    private function client(string $key): Client
    {
        return new Client($key, null, self::AGENT);
    }

    private function mayAsk(\Model_Admin $admin): bool
    {
        return $this->may($admin, 'automatio', 'ask') && $this->may($admin, 'support', 'view');
    }

    private function may(\Model_Admin $admin, string $module, string $permission): bool
    {
        return $this->di['mod_service']('Staff')->hasPermission($admin, $module, $permission);
    }
}
